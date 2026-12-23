import { type SQL, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { sqlStatement } from "../../../platform"
import { commerceGroupIds } from "./commerceGroupIds"

/** Price lists of the groups in the JSON array `groupIds`, as a JSON array; higher priority first. */
export const groupPriceListsSql = (groupIds: SQL): SQL<string> =>
  sql<string>`(SELECT json_group_array(x."id") FROM (SELECT DISTINCT l."id", l."priority"
    FROM "price_list_targets" t JOIN "price_lists" l ON l."id" = t."price_list_id"
    WHERE t."customer_group_id" IN (SELECT "value" FROM json_each(${groupIds}))
    ORDER BY l."priority" DESC, l."id") x)`

/** The lists a customer gets through their commerce groups (`commerceGroupIds`). */
export async function groupPriceListIds(
  p: Pick<Platform, "batch">,
  groupIds: readonly number[],
): Promise<number[]> {
  if (groupIds.length === 0) return []
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT ${groupPriceListsSql(sql`${JSON.stringify(groupIds)}`)} AS "ids"`),
  ])
  return JSON.parse(String(rows[0]?.ids ?? "[]")) as number[]
}

/** What a customer's commerce groups bring to pricing, for reads made on their behalf. */
export async function commerceSession(
  p: Pick<Platform, "batch" | "db">,
  customerId: number,
): Promise<{ groupIds: number[]; priceListIds: number[] }> {
  const groupIds = await commerceGroupIds(p, customerId)
  return { groupIds, priceListIds: await groupPriceListIds(p, groupIds) }
}
