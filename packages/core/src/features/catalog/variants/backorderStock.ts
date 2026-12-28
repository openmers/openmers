import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"

/**
 * Stock is taken from a row, and a variant that never had stock has none: gives one sold on
 * backorder an empty row in the first warehouse of the channel, so that it can be ordered.
 */
export function backorderStockStatement(
  variantPublicId: string,
  channelId: number,
  now: number,
  guard: SQL = sql`1 = 1`,
): AtomicStatement {
  return sqlStatement(sql`INSERT INTO "stock_levels" ("variant_id", "location_id", "created_at", "updated_at")
    SELECT v."id", c."location_id", ${now}, ${now} FROM "product_variants" v
      JOIN "channel_stock_locations" c ON c."channel_id" = ${channelId}
      JOIN "stock_locations" l ON l."id" = c."location_id" AND l."active" = 1
    WHERE v."public_id" = ${variantPublicId} AND v."base_variant_id" IS NULL AND ${guard}
      AND NOT EXISTS (SELECT 1 FROM "stock_levels" s WHERE s."variant_id" = v."id")
      AND NOT EXISTS (SELECT 1 FROM "variant_components" x WHERE x."variant_id" = v."id")
    ORDER BY c."priority", c."location_id" LIMIT 1`)
}
