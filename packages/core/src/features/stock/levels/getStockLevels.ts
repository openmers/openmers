import { channelStockLocations, productVariants, stockLevels, stockLocations } from "@openmers/db"
import { and, asc, eq, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import type { StockCtx } from "../types"

export type StockLevelItem = {
  location: string
  onHand: number
  reserved: number
  safety: number
  /** `on_hand − reserved − safety` (04-stok §1). */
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
        safety: stockLevels.safety,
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
  return rows.map((r) => ({ ...r, available: r.onHand - r.reserved - r.safety }))
}
