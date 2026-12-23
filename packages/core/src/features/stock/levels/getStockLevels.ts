import { channelStockLocations, productVariants, stockLevels, stockLocations } from "@openmers/db"
import { and, asc, eq, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import type { StockCtx } from "../types"

export type StockLevelItem = {
  location: string
  onHand: number
  reserved: number
  /** Held back as a buffer; `damaged` and `quality` are held back too. */
  safety: number
  damaged: number
  quality: number
  bin: string | null
  /** On its way here with an open transfer or purchase order. */
  incoming: number
  /** `on_hand − reserved` without everything held back (04-stok §1). */
  available: number
  version: number
}

/** The variant's warehouse rows linked to the channel; via the `stock_levels` PK prefix (`assertNoFullScan`). */
export function getStockLevelsQuery(db: Db, channelId: number, variantPublicId: string) {
  const variantId = sql`(SELECT ${productVariants.id} FROM ${productVariants}
    WHERE ${productVariants.publicId} = ${variantPublicId} AND ${productVariants.deletedAt} IS NULL)`
  return (
    db
      .select({
        location: stockLocations.publicId,
        onHand: stockLevels.onHand,
        reserved: stockLevels.reserved,
        held: stockLevels.safety,
        damaged: stockLevels.damaged,
        quality: stockLevels.quality,
        bin: stockLevels.bin,
        incoming: sql<number>`(SELECT coalesce(sum(i."quantity" - i."received" - i."rejected"), 0)
          FROM "stock_order_items" i JOIN "stock_orders" o ON o."id" = i."stock_order_id"
          WHERE i."variant_id" = ${stockLevels.variantId} AND o."status" = 'open'
            AND o."location_id" = ${stockLevels.locationId})`,
        version: stockLevels.version,
      })
      .from(stockLevels)
      .innerJoin(stockLocations, eq(stockLocations.id, stockLevels.locationId))
      .innerJoin(
        channelStockLocations,
        and(
          eq(channelStockLocations.locationId, stockLevels.locationId),
          eq(channelStockLocations.channelId, channelId),
        ),
      )
      // a deleted warehouse shows only while something came back to it, so it can be moved out
      .where(
        sql`${stockLevels.variantId} = ${variantId}
        AND (${stockLocations.deletedAt} IS NULL OR ${stockLevels.onHand} > 0)`,
      )
      .orderBy(asc(stockLocations.publicId))
  )
}

export async function getStockLevels(
  ctx: Pick<StockCtx, "platform" | "channel">,
  variantPublicId: string,
): Promise<StockLevelItem[]> {
  const rows = await getStockLevelsQuery(ctx.platform.db, ctx.channel.id, variantPublicId)
  return rows.map(({ held, ...r }) => ({
    ...r,
    safety: held - r.damaged - r.quality,
    available: r.onHand - r.reserved - held,
  }))
}
