import { sql } from "drizzle-orm"
import {
  brokenSetSql,
  channelAvailableSql,
  type SetPart,
  type StockNeedLine,
  setPartsJsonSql,
  stockNeeds,
} from "../../../lib/setParts"
import { type Platform, sqlStatement } from "../../../platform"

export type ReorderLine = {
  name: string
  quantity: number
  variantPublicId: string
  personalization: unknown
  /** Variant and product still exist, the product is `active`, and the stock is enough. */
  available: boolean
}

// A corrupt personalization column must not fail the whole reorder; that line just loses it.
function json(raw: unknown): unknown {
  if (typeof raw !== "string") return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** An image personalization stores a `med_…` upload id that belongs to the cart it was placed from. */
function needsImage(personalization: unknown): boolean {
  return (
    personalization !== null &&
    typeof personalization === "object" &&
    Object.values(personalization).some(
      (value) => typeof value === "string" && value.startsWith("med_"),
    )
  )
}

/**
 * The order's lines with what re-adding them needs. Stock counts as in the shop: a pack takes from its
 * base variant, a set from its components, and a backorderable variant may go below zero. `customerId`
 * makes another customer's order `null`; a guest token is resolved to its own order before this runs.
 */
export async function loadReorderLines(
  p: Pick<Platform, "batch">,
  input: {
    orderPublicId: string
    channelId: number
    customerId?: number
    /** Lines already in the cart: their stock is taken. */
    inCart: readonly StockNeedLine[]
  },
): Promise<ReorderLine[] | null> {
  const { channelId, customerId } = input
  const customer =
    customerId === undefined ? sql`` : sql` AND "orders"."customer_id" = ${customerId}`
  const owner = sql`"orders"."public_id" = ${input.orderPublicId}
    AND "orders"."channel_id" = ${channelId}${customer}`
  const [orderRows = [], lineRows = []] = await p.batch([
    sqlStatement(sql`SELECT "id" FROM "orders" WHERE ${owner}`),
    sqlStatement(sql`SELECT l."name", l."quantity", l."personalization",
        v."id" AS "variant_id", v."public_id" AS "variant_public_id", v."base_variant_id",
        v."unit_factor", v."track_inventory", v."allow_backorder",
        ${setPartsJsonSql(sql`v."id"`, "")} AS "parts",
        v."deleted_at" IS NOT NULL OR p."deleted_at" IS NOT NULL OR p."status" <> 'active'
          OR ${brokenSetSql(sql`v."id"`)} AS "gone"
      FROM "order_lines" l
      JOIN "orders" ON "orders"."id" = l."order_id"
      JOIN "product_variants" v ON v."id" = l."variant_id"
      JOIN "products" p ON p."id" = v."product_id"
      WHERE ${owner} ORDER BY l."id"`),
  ])
  if (!orderRows[0]) return null

  const lines = lineRows.map((row) => {
    const parts = JSON.parse(String(row.parts)) as SetPart[]
    const line: StockNeedLine = {
      variantId: Number(row.variant_id),
      quantity: Number(row.quantity),
      trackInventory: Number(row.track_inventory) === 1,
      baseVariantId: row.base_variant_id === null ? null : Number(row.base_variant_id),
      unitFactor: Number(row.unit_factor),
      parts: parts.length > 0 ? parts : null,
    }
    return { row, need: stockNeeds([line]) }
  })
  const stockIds = [...new Set(lines.flatMap(({ need }) => [...need.keys()]))]
  const [stockRows = []] = await p.batch([
    sqlStatement(sql`SELECT i."value" AS "id", ${channelAvailableSql(sql`i."value"`, channelId, true)} AS "left"
      FROM json_each(${JSON.stringify(stockIds)}) i`),
  ])
  const taken = stockNeeds(input.inCart)
  const left = new Map(
    stockRows.map((row) => [Number(row.id), Number(row.left) - (taken.get(Number(row.id)) ?? 0)]),
  )
  return lines.map(({ row, need }) => {
    const quantity = Number(row.quantity)
    const enough =
      Number(row.allow_backorder) === 1 ||
      [...need].every(([id, units]) => (left.get(id) ?? 0) >= units)
    const personalization = json(row.personalization)
    // An image field needs a fresh upload owned by the current cart, so that line is skipped.
    const available =
      Number(row.gone) === 0 &&
      enough &&
      !needsImage(personalization) &&
      quantity >= 1 &&
      quantity <= 9999
    // Lines that take the same stock share it, so a later line only gets what is left.
    if (available) for (const [id, units] of need) left.set(id, (left.get(id) ?? 0) - units)
    return {
      name: String(row.name),
      quantity,
      variantPublicId: String(row.variant_public_id),
      personalization,
      available,
    }
  })
}
