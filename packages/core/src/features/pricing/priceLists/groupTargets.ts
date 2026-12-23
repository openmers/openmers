import { customerGroups, priceLists, priceListTargets } from "@openmers/db"
import { and, eq, isNotNull, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, sqlStatement } from "../../../platform"
import { type PriceListType, PricingError } from "../types"

export type PriceListGroup = { id: string; name: string }

/**
 * Internal ids of the groups a list is for. Only a contract list may name groups: the other types are
 * open to every shopper. Only a commerce group reaches the shopper's session, so any other would
 * never give its price.
 */
export async function resolveListGroups(
  db: Db,
  type: PriceListType,
  publicIds: readonly string[],
): Promise<number[]> {
  const wanted = [...new Set(publicIds)]
  if (wanted.length === 0) return []
  if (type !== "contract") {
    throw new PricingError("INVALID_INPUT", "only a contract price list can be for customer groups")
  }
  const rows = await db
    .select({
      id: customerGroups.id,
      publicId: customerGroups.publicId,
      name: customerGroups.name,
      commerce: customerGroups.affectsCommerce,
    })
    .from(customerGroups)
    .where(
      sql`${customerGroups.publicId} IN (SELECT "value" FROM json_each(${JSON.stringify(wanted)}))`,
    )
  const missing = wanted.find((id) => !rows.some((row) => row.publicId === id))
  if (missing) throw new PricingError("INVALID_INPUT", `unknown customer group: ${missing}`)
  const other = rows.find((row) => !row.commerce)
  if (other) {
    throw new PricingError(
      "INVALID_INPUT",
      `the group "${other.name}" was not created to affect prices, use a commerce group`,
    )
  }
  return rows.map((row) => row.id)
}

/** Replaces the groups of a list while `guard` holds; company targets stay. */
export function groupTargetStatements(
  listId: SQL,
  groupIds: readonly number[],
  now: number,
  guard: SQL,
): AtomicStatement[] {
  return [
    sqlStatement(sql`DELETE FROM "price_list_targets" WHERE "price_list_id" = ${listId}
      AND "customer_group_id" IS NOT NULL AND ${guard}`),
    ...(groupIds.length > 0
      ? [
          sqlStatement(sql`INSERT INTO "price_list_targets"
              ("price_list_id", "customer_group_id", "created_at")
            SELECT ${listId}, "value", ${now} FROM json_each(${JSON.stringify(groupIds)})
            WHERE ${guard}`),
        ]
      : []),
  ]
}

/** Groups each of the channel's lists is for, by list public id. */
export async function listGroupTargets(
  db: Db,
  channelId: number,
): Promise<Map<string, PriceListGroup[]>> {
  const rows = await db
    .select({ list: priceLists.publicId, id: customerGroups.publicId, name: customerGroups.name })
    .from(priceListTargets)
    .innerJoin(priceLists, eq(priceLists.id, priceListTargets.priceListId))
    .innerJoin(customerGroups, eq(customerGroups.id, priceListTargets.customerGroupId))
    .where(and(eq(priceLists.channelId, channelId), isNotNull(priceListTargets.customerGroupId)))
    .orderBy(customerGroups.name)
  const out = new Map<string, PriceListGroup[]>()
  for (const { list, ...group } of rows) out.set(list, [...(out.get(list) ?? []), group])
  return out
}
