import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../../platform"

export type ProductFigures = {
  /** Lowest and highest single-unit price in the channel's default list; null without one. */
  price: { min: number; max: number; currency: string } | null
  variantCount: number
  /** Sellable quantity in the channel over the variants that track stock; null when none does. */
  available: number | null
}

/**
 * Price range and sellable stock of the listed products, one statement for the page. The stock sum
 * counts the same warehouses as the storefront: linked to the channel and active.
 */
export async function listFigures(
  p: Pick<Platform, "batch">,
  channel: { id: number; defaultPriceListId: number | null },
  productIds: readonly number[],
): Promise<Map<number, ProductFigures>> {
  if (productIds.length === 0) return new Map()
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT v."product_id", count(*) AS variants,
        min(p."amount") AS low, max(p."amount") AS high, min(p."currency") AS currency,
        sum(v."track_inventory") AS tracked,
        sum(CASE WHEN v."track_inventory" THEN
          (SELECT coalesce(sum(s."on_hand" - s."reserved" - s."safety"), 0)
            FROM "stock_levels" s
            JOIN "channel_stock_locations" c ON c."location_id" = s."location_id"
              AND c."channel_id" = ${channel.id}
            JOIN "stock_locations" l ON l."id" = s."location_id" AND l."active" = 1
            WHERE s."variant_id" = v."id") END) AS available
      FROM "product_variants" v
      LEFT JOIN "prices" p ON p."price_list_id" = ${channel.defaultPriceListId}
        AND p."variant_id" = v."id" AND p."min_qty" = 1
      WHERE v."deleted_at" IS NULL
        AND v."product_id" IN (SELECT "value" FROM json_each(${JSON.stringify(productIds)}))
      GROUP BY v."product_id"`),
  ])
  return new Map(
    rows.map((r) => [
      Number(r.product_id),
      {
        price:
          r.low === null
            ? null
            : { min: Number(r.low), max: Number(r.high), currency: String(r.currency) },
        variantCount: Number(r.variants),
        available: Number(r.tracked) > 0 ? Number(r.available) : null,
      },
    ]),
  )
}
