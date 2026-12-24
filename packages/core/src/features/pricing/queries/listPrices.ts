import { prices, productChannels, products, productVariants } from "@openmers/db"
import { and, asc, eq, isNull, type SQL, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import { escapeLike } from "../../../lib/like"
import { variantLabels } from "../../../lib/variantLabels"
import type { Db } from "../../../platform"
import { firstAssetKeys } from "../../catalog/products/queries/listProducts"
import { findPriceList } from "../priceLists/statements"
import { type PricingCtx, PricingError } from "../types"

/** `fixed`: typed in; `rule`: from the list this one follows; `none`: not in the list. */
export type PriceOrigin = "fixed" | "rule" | "none"

export type ListPricesInput = {
  priceListPublicId: string
  /** Part of a SKU or a product name. */
  q?: string
  show?: PriceOrigin
  cursor?: string
  limit?: number
  /** Admin `products` record policy; variants of products outside it are left out. */
  scoped?: SQL
}

export type ListedPrice = {
  variantPublicId: string
  productPublicId: string
  productName: string
  variantName: string
  sku: string
  thumbnailUrl: string | null
  origin: PriceOrigin
  amount: number | null
  compareAtAmount: number | null
  /** Price in the shop's own list, in its currency. */
  mainAmount: number | null
}

const CURSOR = /^(\d{1,15})\.(\d{1,15})$/

/** Variants of the channel with their price in one list; keyset on (product, variant). */
export function listPricesQuery(
  db: Db,
  input: ListPricesInput & { listId: number; channelId: number; mainListId: number | null },
) {
  const filters: (SQL | undefined)[] = [
    eq(productChannels.channelId, input.channelId),
    isNull(products.deletedAt),
    isNull(productVariants.deletedAt),
    input.scoped,
  ]
  if (input.cursor) {
    const [, product, variant] = CURSOR.exec(input.cursor) ?? []
    if (!product || !variant) throw new PricingError("INVALID_INPUT", "invalid cursor")
    filters.push(
      sql`(${productChannels.productId}, ${productVariants.id}) > (${Number(product)}, ${Number(variant)})`,
    )
  }
  if (input.show === "none") filters.push(isNull(prices.amount))
  else if (input.show) filters.push(eq(prices.derived, input.show === "rule"))
  const term = input.q?.trim().slice(0, 100)
  if (term) {
    const pattern = `%${escapeLike(term)}%`
    filters.push(sql`(${productVariants.sku} LIKE ${pattern} ESCAPE '\\' OR EXISTS (
      SELECT 1 FROM "product_translations" t WHERE t."product_id" = ${products.id}
        AND t."name" LIKE ${pattern} ESCAPE '\\'))`)
  }
  const main = alias(prices, "main_price")
  return db
    .select({
      id: productVariants.id,
      productId: productVariants.productId,
      variantPublicId: productVariants.publicId,
      productPublicId: products.publicId,
      sku: productVariants.sku,
      amount: prices.amount,
      compareAtAmount: prices.compareAtAmount,
      derived: prices.derived,
      mainAmount: main.amount,
    })
    .from(productChannels)
    .innerJoin(products, eq(products.id, productChannels.productId))
    .innerJoin(productVariants, eq(productVariants.productId, products.id))
    .leftJoin(
      prices,
      and(
        eq(prices.priceListId, input.listId),
        eq(prices.variantId, productVariants.id),
        eq(prices.minQty, 1),
      ),
    )
    .leftJoin(
      main,
      and(
        eq(main.priceListId, input.mainListId ?? -1),
        eq(main.variantId, productVariants.id),
        eq(main.minQty, 1),
      ),
    )
    .where(and(...filters))
    .orderBy(asc(productChannels.productId), asc(productVariants.id))
    .limit((input.limit ?? 50) + 1)
}

/** One page of a price list as a merchant sees it: every variant, priced or not. */
export async function listPrices(
  ctx: Pick<PricingCtx, "platform" | "channel" | "lang">,
  input: ListPricesInput,
): Promise<{ items: ListedPrice[]; nextCursor: string | null }> {
  const { db, storage } = ctx.platform
  const channelId = ctx.channel.id
  const list = await findPriceList(db, input.priceListPublicId, channelId)
  const limit = input.limit ?? 50
  const rows = await listPricesQuery(db, {
    ...input,
    channelId,
    listId: list.id,
    mainListId: ctx.channel.defaultPriceListId,
  })
  const page = rows.slice(0, limit)
  const [labels, images] = await Promise.all([
    variantLabels(db, { rows: page, lang: ctx.lang, channelId }),
    firstAssetKeys(db, channelId, [...new Set(page.map((row) => row.productId))]),
  ])
  const last = page.at(-1)
  return {
    items: page.map(({ id, productId, derived, ...row }) => {
      const image = images.get(productId)
      return {
        ...row,
        productName: labels.get(id)?.product ?? "",
        variantName: labels.get(id)?.variant ?? "",
        thumbnailUrl: image === undefined ? null : storage.url(image),
        origin: row.amount === null ? "none" : derived ? "rule" : "fixed",
      }
    }),
    nextCursor: rows.length > limit && last ? `${last.productId}.${last.id}` : null,
  }
}
