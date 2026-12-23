import { type SQL, sql } from "drizzle-orm"

export { channelAvailableSql } from "../../../lib/setParts"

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
