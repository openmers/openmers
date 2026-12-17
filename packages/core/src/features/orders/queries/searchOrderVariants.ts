import {
  channels,
  optionValues,
  optionValueTranslations,
  prices,
  productChannels,
  productOptions,
  products,
  productTranslations,
  productVariants,
  variantChannels,
  variantOptionValues,
} from "@openmers/db"
import { and, asc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm"
import { type Db, inChunks, type Platform } from "../../../platform"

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
}

export const VARIANT_SEARCH_DEFAULT = 20
export const VARIANT_SEARCH_MAX = 50

function pageSize(limit: number | undefined): number {
  return Math.min(Math.max(1, Math.trunc(limit ?? VARIANT_SEARCH_DEFAULT)), VARIANT_SEARCH_MAX)
}

/** `%` and `_` in user input are literals; the query always binds them as parameters. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

function pickName(
  rows: ReadonlyArray<{ lang: string; channelId: number | null; name: string }>,
  lang: string,
): string {
  if (rows.length === 0) return ""
  const score = (row: { lang: string; channelId: number | null }) =>
    (row.lang === lang ? 0 : 2) + (row.channelId === null ? 1 : 0)
  return [...rows].sort((a, b) => score(a) - score(b))[0]?.name ?? ""
}

type ComboRow = {
  variantId: number
  optionId: number
  optionPosition: number
  valueCode: string
  lang: string | null
  name: string | null
}

function variantName(rows: ComboRow[] | undefined, lang: string): string {
  if (!rows || rows.length === 0) return ""
  const byOption = new Map<number, ComboRow[]>()
  for (const row of rows) {
    const list = byOption.get(row.optionId) ?? []
    list.push(row)
    byOption.set(row.optionId, list)
  }
  return [...byOption.values()]
    .sort((a, b) => (a[0]?.optionPosition ?? 0) - (b[0]?.optionPosition ?? 0))
    .map(
      (list) =>
        list.find((row) => row.lang === lang && row.name)?.name ??
        list[0]?.name ??
        list[0]?.valueCode ??
        "",
    )
    .filter((name) => name !== "")
    .join(" / ")
}

/**
 * Variants sold in the channel whose SKU or product translation name matches `q`. Channel membership
 * is the order-create rule (`product_channels` + `variant_channels`); stock is not required.
 */
export function searchOrderVariantsQuery(db: Db, input: SearchOrderVariantsInput) {
  const term = input.q.trim().slice(0, 100)
  const pattern = `%${escapeLike(term)}%`
  const search = sql`(${productVariants.sku} LIKE ${pattern} ESCAPE '\\'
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
  ctx: { platform: Pick<Platform, "db">; lang: string },
  input: SearchOrderVariantsInput,
): Promise<{ items: OrderVariantSearchItem[] }> {
  const db = ctx.platform.db
  if (input.q.trim() === "") return { items: [] }
  const rows = await searchOrderVariantsQuery(db, input)
  if (rows.length === 0) return { items: [] }

  const variantIds = rows.map((row) => row.id)
  const productIds = [...new Set(rows.map((row) => row.productId))]
  const [channelInfo] = await db
    .select({
      defaultPriceListId: channels.defaultPriceListId,
      defaultCurrency: channels.defaultCurrency,
    })
    .from(channels)
    .where(eq(channels.id, input.channelId))
    .limit(1)
  const listId = channelInfo?.defaultPriceListId ?? null
  const [names, combos, priceRows] = await Promise.all([
    inChunks(productIds, (chunk) =>
      db
        .select({
          productId: productTranslations.productId,
          lang: productTranslations.lang,
          channelId: productTranslations.channelId,
          name: productTranslations.name,
        })
        .from(productTranslations)
        .where(
          and(
            inArray(productTranslations.productId, chunk),
            sql`(${productTranslations.channelId} IS NULL OR ${productTranslations.channelId} = ${input.channelId})`,
          ),
        ),
    ),
    inChunks(variantIds, (chunk) =>
      db
        .select({
          variantId: variantOptionValues.variantId,
          optionId: productOptions.id,
          optionPosition: productOptions.position,
          valueCode: optionValues.code,
          lang: optionValueTranslations.lang,
          name: optionValueTranslations.name,
        })
        .from(variantOptionValues)
        .innerJoin(productOptions, eq(productOptions.id, variantOptionValues.optionId))
        .innerJoin(optionValues, eq(optionValues.id, variantOptionValues.optionValueId))
        .leftJoin(
          optionValueTranslations,
          eq(optionValueTranslations.optionValueId, optionValues.id),
        )
        .where(inArray(variantOptionValues.variantId, chunk)),
    ),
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

  const namesByProduct = new Map<number, typeof names>()
  for (const row of names) {
    const list = namesByProduct.get(Number(row.productId)) ?? []
    list.push({
      ...row,
      productId: Number(row.productId),
      channelId: row.channelId === null ? null : Number(row.channelId),
    })
    namesByProduct.set(Number(row.productId), list)
  }
  const combosByVariant = new Map<number, ComboRow[]>()
  for (const row of combos) {
    const list = combosByVariant.get(Number(row.variantId)) ?? []
    list.push({
      variantId: Number(row.variantId),
      optionId: Number(row.optionId),
      optionPosition: Number(row.optionPosition),
      valueCode: row.valueCode,
      lang: row.lang,
      name: row.name,
    })
    combosByVariant.set(Number(row.variantId), list)
  }
  const priceByVariant = new Map(
    priceRows.map((row) => [Number(row.variantId), Number(row.amount)]),
  )
  const currency = channelInfo?.defaultCurrency ?? ""

  return {
    items: rows.map((row) => ({
      publicId: row.publicId,
      sku: row.sku,
      productName: pickName(namesByProduct.get(Number(row.productId)) ?? [], ctx.lang),
      variantName: variantName(combosByVariant.get(Number(row.id)), ctx.lang),
      price: priceByVariant.get(Number(row.id)) ?? null,
      currency,
    })),
  }
}
