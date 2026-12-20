import {
  channelStockLocations,
  channels,
  productTranslations,
  productVariants,
  stockLevels,
  stockLocations,
} from "@openmers/db"
import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { loadLowStockThreshold } from "../../stock"
import type { RowLoader } from "./rows"

type NameRow = { productId: number; lang: string; channelId: number | null; name: string }

function pickProductName(rows: NameRow[] | undefined, lang: string): string {
  if (!rows || rows.length === 0) return ""
  const score = (row: NameRow) => (row.lang === lang ? 0 : 2) + (row.channelId == null ? 1 : 0)
  return [...rows].sort((a, b) => score(a) - score(b))[0]?.name ?? ""
}

/** Channel low-stock variants, keyset on the variant id, using the channel's own threshold. */
export function lowStockLoader(p: Pick<Platform, "db">, channelId: number): RowLoader {
  return async (after, limit) => {
    const threshold = await loadLowStockThreshold(p.db, channelId)
    const [channel] = await p.db
      .select({ lang: channels.defaultLang })
      .from(channels)
      .where(eq(channels.id, channelId))
      .limit(1)
    const lang = channel?.lang ?? "en"
    const available = sql<number>`coalesce(sum(${stockLevels.onHand} - ${stockLevels.reserved} - ${stockLevels.safety}), 0)`
    const rows = await p.db
      .select({
        cursor: stockLevels.variantId,
        variant: productVariants.publicId,
        sku: productVariants.sku,
        productId: productVariants.productId,
        available,
      })
      .from(stockLevels)
      .innerJoin(
        channelStockLocations,
        and(
          eq(channelStockLocations.locationId, stockLevels.locationId),
          eq(channelStockLocations.channelId, channelId),
        ),
      )
      .innerJoin(
        stockLocations,
        and(eq(stockLocations.id, stockLevels.locationId), eq(stockLocations.active, true)),
      )
      .innerJoin(
        productVariants,
        and(eq(productVariants.id, stockLevels.variantId), isNull(productVariants.deletedAt)),
      )
      .where(gt(stockLevels.variantId, after))
      .groupBy(stockLevels.variantId)
      .having(sql`${available} <= ${threshold}`)
      .orderBy(asc(stockLevels.variantId))
      .limit(limit)
    const productIds = [...new Set(rows.map((row) => Number(row.productId)))]
    const byProduct = new Map<number, NameRow[]>()
    if (productIds.length > 0) {
      const names = await p.db
        .select({
          productId: productTranslations.productId,
          lang: productTranslations.lang,
          channelId: productTranslations.channelId,
          name: productTranslations.name,
        })
        .from(productTranslations)
        .where(
          and(
            inArray(productTranslations.productId, productIds),
            sql`(${productTranslations.channelId} IS NULL OR ${productTranslations.channelId} = ${channelId})`,
          ),
        )
      for (const row of names) {
        const list = byProduct.get(Number(row.productId)) ?? []
        list.push({ ...row, channelId: row.channelId == null ? null : Number(row.channelId) })
        byProduct.set(Number(row.productId), list)
      }
    }
    return rows.map((row) => ({
      id: Number(row.cursor),
      cells: [
        row.variant,
        pickProductName(byProduct.get(Number(row.productId)), lang),
        row.sku,
        Number(row.available),
      ],
    }))
  }
}
