import { productVariants } from "@openmers/db"
import { eq, or, type SQL, type SQLWrapper, sql } from "drizzle-orm"
import { setSellableSql } from "../../lib/setParts"

/**
 * Sellable units of the selected `product_variants` row over the channel's stock locations. A bundle
 * sells from its base variant's stock, `unit_factor` units at a time; a set from its
 * components, counting what a component may still sell on backorder.
 */
export function sellableUnitsSql(channelId: number | SQLWrapper) {
  return sql<number>`coalesce(${setSellableSql(sql`${productVariants.id}`, sql`${channelId}`, true)}, (SELECT coalesce(sum(s."on_hand" - s."reserved" - s."safety"), 0)
    FROM "stock_levels" s JOIN "channel_stock_locations" c
      ON c."location_id" = s."location_id" AND c."channel_id" = ${channelId}
    JOIN "stock_locations" l ON l."id" = s."location_id" AND l."active" = 1
    WHERE s."variant_id" = coalesce(${productVariants.baseVariantId}, ${productVariants.id})))`
}

/** The variant can be ordered right now: untracked, backorderable, or enough sellable units. */
export function orderableSql(channelId: number | SQLWrapper): SQL {
  return or(
    eq(productVariants.trackInventory, false),
    eq(productVariants.allowBackorder, true),
    sql`${sellableUnitsSql(channelId)} >= ${productVariants.unitFactor}`,
  ) as SQL
}
