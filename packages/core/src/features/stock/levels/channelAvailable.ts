import { type SQL, sql } from "drizzle-orm"

/**
 * The variant's sellable (`on_hand − reserved − safety`) over the warehouses the channel sells
 * from: linked through `channel_stock_locations` and active. Same rows as the storefront bucket.
 */
export function channelAvailableSql(variantId: number | SQL, channelId: number | SQL): SQL {
  return sql`(SELECT coalesce(sum(s."on_hand" - s."reserved" - s."safety"), 0)
    FROM "stock_levels" s
    JOIN "channel_stock_locations" c ON c."location_id" = s."location_id" AND c."channel_id" = ${channelId}
    JOIN "stock_locations" l ON l."id" = s."location_id" AND l."active" = 1
    WHERE s."variant_id" = ${variantId})`
}

/** `delta` when the written warehouse counts for the channel, else 0 (the channel sum does not move). */
export function channelDeltaSql(
  delta: number | SQL,
  channelId: number | SQL,
  locationId?: number | SQL,
): SQL {
  if (locationId === undefined) return sql`(${delta})`
  return sql`(CASE WHEN EXISTS (SELECT 1 FROM "channel_stock_locations" c
      JOIN "stock_locations" l ON l."id" = c."location_id" AND l."active" = 1
      WHERE c."channel_id" = ${channelId} AND c."location_id" = ${locationId})
    THEN ${delta} ELSE 0 END)`
}
