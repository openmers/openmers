import {
  channels,
  prices,
  productChannels,
  products,
  productTranslations,
  productVariants,
  variantChannels,
} from "@openmers/db"
import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import { variantLabels } from "../../../lib/variantLabels"
import { type Db, inChunks, type Platform } from "../../../platform"
import { firstAssetKeys } from "../../catalog/products/queries/listProducts"

export type SearchOrderVariantsInput = {
  channelId: number
  lang: string
  q: string
  limit?: number
  /** Admin `products` record policy; variants of products outside it are left out. */
  scoped?: SQL
}

export type OrderVariantSearchItem = {
  publicId: string
  sku: string
  productName: string
  variantName: string
  price: number | null
  currency: string
  thumbnailUrl: string | null
}

export const VARIANT_SEARCH_DEFAULT = 20
export const VARIANT_SEARCH_MAX = 50

function pageSize(limit: number | undefined): number {
  return Math.min(Math.max(1, Math.trunc(limit ?? VARIANT_SEARCH_DEFAULT)), VARIANT_SEARCH_MAX)
}

/**
 * Variants sold in the channel whose SKU or product translation name matches `q`, or whose public id it is. Channel membership
 * is the order-create rule (`product_channels` + `variant_channels`); stock is not required.
 */
export function searchOrderVariantsQuery(db: Db, input: SearchOrderVariantsInput) {
  const term = input.q.trim().slice(0, 100)
  const pattern = `%${escapeLike(term)}%`
  const search = sql`(${productVariants.publicId} = ${term} OR ${productVariants.sku} LIKE ${pattern} ESCAPE '\\'
    OR EXISTS (SELECT 1 FROM ${productTranslations}
      WHERE ${productTranslations.productId} = ${productVariants.productId}
        AND ${productTranslations.name} LIKE ${pattern} ESCAPE '\\'))`
  const filters: SQL[] = [
    eq(productChannels.channelId, input.channelId),
    isNull(products.deletedAt),
    isNull(productVariants.deletedAt),
    search,
  ]
  if (input.scoped) filters.push(input.scoped)
  return db
    .select({
      id: productVariants.id,
      publicId: productVariants.publicId,
      sku: productVariants.sku,
      productId: productVariants.productId,
    })
    .from(productChannels)
    .innerJoin(products, eq(products.id, productChannels.productId))
    .innerJoin(productVariants, eq(productVariants.productId, productChannels.productId))
    .innerJoin(
      variantChannels,
      and(
        eq(variantChannels.variantId, productVariants.id),
        eq(variantChannels.channelId, input.channelId),
      ),
    )
    .where(and(...filters))
    .orderBy(asc(productVariants.id))
    .limit(pageSize(input.limit))
}

/** Admin order picker search: every channel variant, priced from the default list when present. */
export async function searchOrderVariants(
  ctx: { platform: Pick<Platform, "db" | "storage">; lang: string },
  input: SearchOrderVariantsInput,
): Promise<{ items: OrderVariantSearchItem[] }> {
  const db = ctx.platform.db
  if (input.q.trim() === "") return { items: [] }
  const rows = await searchOrderVariantsQuery(db, input)
  if (rows.length === 0) return { items: [] }

  const variantIds = rows.map((row) => row.id)
  const [channelInfo] = await db
    .select({
      defaultPriceListId: channels.defaultPriceListId,
      defaultCurrency: channels.defaultCurrency,
    })
    .from(channels)
    .where(eq(channels.id, input.channelId))
    .limit(1)
  const listId = channelInfo?.defaultPriceListId ?? null
  const [labels, images, priceRows] = await Promise.all([
    variantLabels(db, { rows, lang: ctx.lang, channelId: input.channelId }),
    firstAssetKeys(db, input.channelId, [...new Set(rows.map((row) => row.productId))]),
    listId === null
      ? Promise.resolve([])
      : inChunks(variantIds, (chunk) =>
          db
            .select({ variantId: prices.variantId, amount: prices.amount })
            .from(prices)
            .where(
              and(
                eq(prices.priceListId, listId),
                eq(prices.minQty, 1),
                inArray(prices.variantId, chunk),
              ),
            ),
        ),
  ])

  const priceByVariant = new Map(
    priceRows.map((row) => [Number(row.variantId), Number(row.amount)]),
  )
  const currency = channelInfo?.defaultCurrency ?? ""

  return {
    items: rows.map((row) => {
      const image = images.get(row.productId)
      return {
        publicId: row.publicId,
        sku: row.sku,
        productName: labels.get(row.id)?.product ?? "",
        variantName: labels.get(row.id)?.variant ?? "",
        price: priceByVariant.get(Number(row.id)) ?? null,
        currency,
        thumbnailUrl: image === undefined ? null : ctx.platform.storage.url(image),
      }
    }),
  }
}
