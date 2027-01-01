import {
  media,
  mediaChannels,
  prices,
  productAssets,
  products,
  productTranslations,
  productVariants,
} from "@openmers/db"
import { and, desc, eq, inArray, isNull, lt, notExists, or, type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../../../lib/like"
import { type Db, inChunks } from "../../../../platform"
import { allowAllScope, type CompiledScope, withScope } from "../../../auth"
import { checkedConditions, type FieldCondition } from "../../../fieldDefinitions"
import type { CatalogCtx, ProductStatus } from "../types"
import { decodeProductCursor, encodeProductCursor } from "./cursor"
import { fieldFilterSql } from "./fieldFilters"
import { listFigures, type ProductFigures } from "./listFigures"

export type ListProductsInput = {
  cursor?: string
  limit?: number
  status?: ProductStatus
  /** Case-insensitive substring match on any translated name (any language or channel) or active variant SKU. */
  q?: string
  vendor?: string
  productType?: string
  tag?: string
  /** Custom fields that allow it; a product has to fit every one. */
  fields?: FieldCondition[]
  /** Admin record-level policy; absent means a worker/system query without a policy. */
  scope?: CompiledScope
}

export type ProductListItem = {
  publicId: string
  version: number
  status: ProductStatus
  publishAt: number | null
  createdAt: number
  updatedAt: number
  name: string
  slug: string
  /** True when at least one active variant has no price in the channel's default list. */
  hasUnpricedVariant: boolean
  /** URL of the product's first ready, public asset in this channel; null when it has none. */
  thumbnailUrl: string | null
} & ProductFigures

export const PRODUCT_PAGE_DEFAULT = 50
export const PRODUCT_PAGE_MAX = 100

export function productPageSize(limit: number | undefined): number {
  return Math.min(Math.max(1, limit ?? PRODUCT_PAGE_DEFAULT), PRODUCT_PAGE_MAX)
}

/**
 * Keyset page: `(updated_at, public_id)` descending; walks the `(deleted_at, updated_at)`
 * index (`assertNoFullScan` test). The cursor is the last row's `updated_at`+`public_id`.
 */
export function listProductsQuery(db: Db, input: ListProductsInput = {}, more: SQL[] = []) {
  const filters: SQL[] = [isNull(products.deletedAt), ...more]
  if (input.status) filters.push(eq(products.status, input.status))
  if (input.vendor) filters.push(eq(products.vendor, input.vendor))
  if (input.productType) filters.push(eq(products.productType, input.productType))
  if (input.tag) {
    filters.push(
      sql`EXISTS (SELECT 1 FROM json_each(${products.tags}) t WHERE t."value" = ${input.tag})`,
    )
  }
  const term = input.q?.trim().slice(0, 100)
  if (term) {
    const pattern = `%${escapeLike(term)}%`
    filters.push(sql`(EXISTS (SELECT 1 FROM ${productTranslations}
        WHERE ${productTranslations.productId} = ${products.id}
          AND ${productTranslations.name} LIKE ${pattern} ESCAPE '\\')
      OR EXISTS (SELECT 1 FROM ${productVariants}
        WHERE ${productVariants.productId} = ${products.id}
          AND ${productVariants.deletedAt} IS NULL
          AND ${productVariants.sku} LIKE ${pattern} ESCAPE '\\'))`)
  }
  if (input.cursor) {
    const cursor = decodeProductCursor(input.cursor)
    const older = lt(products.updatedAt, cursor.updatedAt)
    const tie = and(
      eq(products.updatedAt, cursor.updatedAt),
      lt(products.publicId, cursor.publicId),
    )
    filters.push(or(older, tie) as SQL)
  }
  const scoped = withScope(input.scope ?? allowAllScope(), {
    table: products,
    where: and(...filters),
  })
  return db
    .select({
      id: products.id,
      publicId: products.publicId,
      version: products.version,
      status: products.status,
      publishAt: products.publishAt,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .where(scoped.where)
    .orderBy(desc(products.updatedAt), desc(products.publicId))
    .limit(productPageSize(input.limit) + 1)
}

/**
 * Product ids among `productIds` that have an active variant with no `prices` row in
 * `defaultPriceListId`; `NOT EXISTS` walks the `prices` PK prefix `(price_list_id, variant_id)`.
 * A channel with no default list returns an empty set (nothing can be checked), so the badge is
 * hidden instead of flagging every product.
 */
export function unpricedVariantProductIdsQuery(
  db: Db,
  defaultPriceListId: number | null,
  productIds: number[],
) {
  if (defaultPriceListId === null || productIds.length === 0) return null
  return db
    .select({ productId: productVariants.productId })
    .from(productVariants)
    .where(
      and(
        inArray(productVariants.productId, productIds),
        isNull(productVariants.deletedAt),
        notExists(
          db
            .select({ one: prices.minQty })
            .from(prices)
            .where(
              and(
                eq(prices.priceListId, defaultPriceListId),
                eq(prices.variantId, productVariants.id),
              ),
            ),
        ),
      ),
    )
    .groupBy(productVariants.productId)
}

/**
 * First ready, public asset key per product for the page's ids, one query per chunk. Channel-linked
 * media only, mirroring the admin media library; ordered by position, then id.
 */
export async function firstAssetKeys(
  db: Db,
  channelId: number,
  productIds: number[],
): Promise<Map<number, string>> {
  const rows = await inChunks(productIds, (chunk) =>
    db
      .select({ productId: productAssets.productId, key: media.key })
      .from(productAssets)
      .innerJoin(media, eq(media.id, productAssets.assetId))
      .innerJoin(
        mediaChannels,
        and(eq(mediaChannels.mediaId, media.id), eq(mediaChannels.channelId, channelId)),
      )
      .where(
        and(
          inArray(productAssets.productId, chunk),
          eq(media.status, "ready"),
          sql`coalesce(${media.mime}, '') NOT LIKE 'video/%'`,
          eq(media.bucket, "public"),
        ),
      )
      .orderBy(productAssets.productId, productAssets.position, productAssets.id),
  )
  const out = new Map<number, string>()
  for (const row of rows) if (!out.has(row.productId)) out.set(row.productId, row.key)
  return out
}

/** The page's product ids that have an unpriced active variant; one query per page. */
async function unpricedProductIds(
  db: Db,
  defaultPriceListId: number | null,
  productIds: number[],
): Promise<Set<number>> {
  const query = unpricedVariantProductIdsQuery(db, defaultPriceListId, productIds)
  if (!query) return new Set()
  const rows = await query
  return new Set(rows.map((row) => row.productId))
}

/** Admin list: cursor-paginated `{ items, nextCursor }`; name/slug in the requested language, else the first translation. */
export async function listProducts(
  ctx: Pick<CatalogCtx, "platform" | "channel" | "lang">,
  input: ListProductsInput = {},
): Promise<{ items: ProductListItem[]; nextCursor: string | null }> {
  const db = ctx.platform.db
  const limit = productPageSize(input.limit)
  const fields = await checkedConditions(db, input.fields ?? [], "filter")
  const rows = await listProductsQuery(db, input, fields.map(fieldFilterSql))
  const page = rows.slice(0, limit)
  const ids = page.map((row) => row.id)
  // The page is capped at PRODUCT_PAGE_MAX, but chunk anyway: the bound-list helper keeps this
  // correct if the page size grows and matches every other id-list read.
  const translations = await inChunks(ids, (chunk) =>
    db
      .select()
      .from(productTranslations)
      .where(
        and(inArray(productTranslations.productId, chunk), isNull(productTranslations.channelId)),
      )
      .orderBy(productTranslations.lang),
  )

  const unpriced = await unpricedProductIds(db, ctx.channel.defaultPriceListId, ids)
  const figures = await listFigures(ctx.platform, ctx.channel, ids)
  const thumbKeys = await firstAssetKeys(db, ctx.channel.id, ids)

  const items = page.map((row) => {
    const forProduct = translations.filter((t) => t.productId === row.id)
    const chosen = forProduct.find((t) => t.lang === ctx.lang) ?? forProduct[0]
    const key = thumbKeys.get(row.id)
    return {
      publicId: row.publicId,
      version: row.version,
      status: row.status,
      publishAt: row.publishAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      name: chosen?.name ?? "",
      slug: chosen?.slug ?? "",
      hasUnpricedVariant: unpriced.has(row.id),
      thumbnailUrl: key === undefined ? null : ctx.platform.storage.url(key),
      ...(figures.get(row.id) ?? { price: null, variantCount: 0, available: null }),
    }
  })
  const last = page.at(-1)
  return {
    items,
    nextCursor: rows.length > limit && last ? encodeProductCursor(last) : null,
  }
}
