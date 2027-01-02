import {
  channelStockLocations,
  products,
  productTranslations,
  productVariants,
  stockLevels,
  stockLocations,
} from "@openmers/db"
import { and, asc, eq, gt, inArray, isNull, type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import { variantLabels } from "../../../lib/variantLabels"
import type { Db } from "../../../platform"
import { loadLowStockThreshold } from "../settings"
import { type StockCtx, StockError } from "../types"

export type ListStockLevelsInput = {
  cursor?: string
  limit?: number
  q?: string
  lowOnly?: boolean
  /** Only this warehouse; the counts are then its own. */
  locationPublicId?: string
  /** Admin `products` record policy; variants of products outside it are left out. */
  scoped?: SQL
}

export type StockLevelRow = {
  variantId: string
  sku: string
  productName: string
  /** Its option values, e.g. "Red / M"; empty for a product without options. */
  variantName: string
  onHand: number
  reserved: number
  /** Damaged, under quality control or kept as a safety buffer. */
  unavailable: number
  /** Set when the list is of one warehouse. */
  bin: string | null
  /** `on_hand − reserved − safety` summed over the channel's warehouses. */
  available: number
}

export const STOCK_LEVELS_PAGE_DEFAULT = 50
export const STOCK_LEVELS_PAGE_MAX = 100

const CURSOR_SHAPE = /^\d{1,16}$/

/** Whole page size within bounds; a missing, NaN or infinite limit uses the default. */
export function pageSize(limit: number | undefined): number {
  const size =
    limit !== undefined && Number.isFinite(limit) ? Math.trunc(limit) : STOCK_LEVELS_PAGE_DEFAULT
  return Math.min(Math.max(1, size), STOCK_LEVELS_PAGE_MAX)
}

/**
 * One row per tracked variant (a level row in one of the channel's linked warehouses), summed over
 * those warehouses — the same rule as the low-stock report. `threshold` keeps variants whose
 * available stock is at or below it. Walks the `stock_levels` PK `(variant_id, …)` in order with a
 * keyset on the variant id (`assertNoFullScan` test).
 */
export function listStockLevelsQuery(
  db: Db,
  channelId: number,
  input: {
    cursor?: string
    limit?: number
    q?: string
    lang: string
    locationPublicId?: string
    threshold?: number
    scoped?: SQL
  },
) {
  const filters: SQL[] = []
  if (input.scoped) {
    filters.push(
      inArray(
        productVariants.productId,
        db.select({ id: products.id }).from(products).where(input.scoped),
      ),
    )
  }
  if (input.cursor) {
    if (!CURSOR_SHAPE.test(input.cursor)) throw new StockError("INVALID_INPUT", "invalid cursor")
    filters.push(gt(stockLevels.variantId, Number(input.cursor)))
  }
  if (input.locationPublicId) filters.push(eq(stockLocations.publicId, input.locationPublicId))
  const term = input.q?.trim().slice(0, 100)
  if (term) {
    const pattern = `%${escapeLike(term)}%`
    filters.push(sql`(${productVariants.sku} LIKE ${pattern} ESCAPE '\\'
      OR ${productVariants.barcode} = ${term} OR ${productVariants.publicId} = ${term}
      OR EXISTS (SELECT 1 FROM ${productTranslations}
        WHERE ${productTranslations.productId} = ${productVariants.productId}
          AND ${productTranslations.name} LIKE ${pattern} ESCAPE '\\'))`)
  }
  // inactive warehouses stay in the on-hand totals but do not sell
  const available = sql<number>`sum(CASE WHEN ${stockLocations.active} = 1
    THEN ${stockLevels.onHand} - ${stockLevels.reserved} - ${stockLevels.safety} ELSE 0 END)`
  const productName = sql<
    string | null
  >`(SELECT ${productTranslations.name} FROM ${productTranslations}
    WHERE ${productTranslations.productId} = ${productVariants.productId}
      AND ${productTranslations.channelId} IS NULL
    ORDER BY ${productTranslations.lang} = ${input.lang} DESC, ${productTranslations.id} LIMIT 1)`
  const query = db
    .select({
      id: stockLevels.variantId,
      variantId: productVariants.publicId,
      productId: productVariants.productId,
      sku: productVariants.sku,
      productName,
      onHand: sql<number>`sum(${stockLevels.onHand})`,
      reserved: sql<number>`sum(${stockLevels.reserved})`,
      unavailable: sql<number>`sum(${stockLevels.safety})`,
      bin: sql<string | null>`min(${stockLevels.bin})`,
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
    .innerJoin(stockLocations, eq(stockLocations.id, stockLevels.locationId))
    .innerJoin(
      productVariants,
      and(eq(productVariants.id, stockLevels.variantId), isNull(productVariants.deletedAt)),
    )
    .where(filters.length > 0 ? and(...filters) : undefined)
    .groupBy(stockLevels.variantId)
  const filtered =
    input.threshold === undefined ? query : query.having(sql`${available} <= ${input.threshold}`)
  return filtered.orderBy(asc(stockLevels.variantId)).limit(pageSize(input.limit) + 1)
}

/** Admin read: channel stock per variant; `lowOnly` applies the channel's low-stock threshold. */
export async function listStockLevels(
  ctx: Pick<StockCtx, "platform" | "channel" | "lang">,
  input: ListStockLevelsInput = {},
): Promise<{ items: StockLevelRow[]; nextCursor: string | null }> {
  const db = ctx.platform.db
  const threshold = input.lowOnly ? await loadLowStockThreshold(db, ctx.channel.id) : undefined
  const limit = pageSize(input.limit)
  const rows = await listStockLevelsQuery(db, ctx.channel.id, {
    ...input,
    lang: ctx.lang,
    threshold,
  })
  const page = rows.slice(0, limit)
  const last = page.at(-1)
  const labels = await variantLabels(db, { rows: page, lang: ctx.lang, channelId: ctx.channel.id })
  return {
    items: page.map((row) => ({
      variantId: row.variantId,
      sku: row.sku,
      productName: row.productName ?? "",
      variantName: labels.get(row.id)?.variant ?? "",
      onHand: Number(row.onHand),
      reserved: Number(row.reserved),
      unavailable: Number(row.unavailable),
      bin: input.locationPublicId ? row.bin : null,
      available: Number(row.available),
    })),
    nextCursor: rows.length > limit && last ? String(last.id) : null,
  }
}
