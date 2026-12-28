import { catalogIndex, products, productVariants, productView } from "@openmers/db"
import { and, asc, eq, gt, inArray, isNotNull } from "drizzle-orm"
import { inChunks } from "../../../platform"
import { type ImageView, imageView, type StoredImage } from "../../media"
import type { StockBucket } from "../../stock"
import { type CatalogIndexCtx, pageSize } from "./shared"
import { decodeCursor } from "./sitemap"
import { indexable, translated } from "./sitemapAlternates"

/** One sellable variant as its product page shows it. */
export type FeedItem = {
  product: string
  variant: string
  slug: string
  name: string
  /** Chosen option values, e.g. `Red / M`; empty when the product has one variant. */
  options: string
  /** Value code per option code, in the shop's order; empty when the product has one variant. */
  choice: Record<string, string>
  sku: string
  brand: string | null
  /** HTML of the product page. */
  description: string | null
  productType: string | null
  googleCategory: string | null
  barcode: string | null
  /** Single-unit price of the default list; `null` for price on request. */
  price: number | null
  /** Price before the discount; `null` when it is not reduced. */
  was: number | null
  currency: string
  stockBucket: StockBucket
  image: ImageView | null
}

type View = {
  product: string
  name: string
  /** Missing in pages built before products had one. */
  vendor?: string | null
  slug: string
  description?: string | null
  images: StoredImage[]
  options: { code: string; values: { code: string; name: string }[] }[]
  price: { currency: string }
  variants: {
    id: string
    sku: string
    options: Record<string, string>
    prices: { amount: number; was?: number }[]
    stock: StockBucket
    images: StoredImage[]
  }[]
}

/**
 * Products for shopping sites, a page of products at a time and one item per variant. It reads the
 * product pages' own model, so number, price and stock are what the linked page shows. Products kept
 * from search engines stay out, as in the sitemap.
 */
export async function productFeed(
  ctx: CatalogIndexCtx,
  input: { cursor?: string; limit?: number },
): Promise<{ items: FeedItem[]; nextCursor: string | null }> {
  const after = decodeCursor(input.cursor)
  const limit = pageSize(input.limit)
  const rows = await ctx.platform.db
    .select({
      id: catalogIndex.variantId,
      data: productView.data,
      productId: products.id,
      productType: products.productType,
      googleCategory: products.googleCategory,
    })
    .from(catalogIndex)
    .innerJoin(products, eq(products.id, catalogIndex.productId))
    .innerJoin(
      productView,
      and(
        eq(productView.channelId, catalogIndex.channelId),
        eq(productView.lang, catalogIndex.lang),
        eq(productView.slug, catalogIndex.slug),
      ),
    )
    .where(
      and(
        eq(catalogIndex.channelId, ctx.channel.id),
        eq(catalogIndex.lang, ctx.lang),
        eq(catalogIndex.groupFirst, true),
        indexable(products.robots),
        translated,
        after === undefined ? undefined : gt(catalogIndex.variantId, after),
      ),
    )
    .orderBy(asc(catalogIndex.variantId))
    .limit(limit + 1)
  const page = rows.slice(0, limit)
  const last = page.at(-1)
  const codes = await barcodes(
    ctx,
    page.map((row) => row.productId),
  )
  return {
    items: page.flatMap((row) => variantItems(ctx, row, codes)),
    nextCursor: rows.length > limit && last ? String(last.id) : null,
  }
}

/** The given variants as the shop shows them, in the order asked; one that left the shop is left out. */
export async function shopItems(
  ctx: CatalogIndexCtx,
  variantPublicIds: readonly string[],
): Promise<FeedItem[]> {
  const rows = await inChunks([...new Set(variantPublicIds)], (ids) =>
    ctx.platform.db
      .selectDistinct({ productId: productView.productId, data: productView.data })
      .from(productVariants)
      .innerJoin(productView, eq(productView.productId, productVariants.productId))
      .where(
        and(
          inArray(productVariants.publicId, ids),
          eq(productView.channelId, ctx.channel.id),
          eq(productView.lang, ctx.lang),
        ),
      ),
  )
  const bare = { productType: null, googleCategory: null }
  const all = rows.flatMap(({ data }) => variantItems(ctx, { data, ...bare }, new Map()))
  const byId = new Map(all.map((item) => [item.variant, item]))
  return variantPublicIds.flatMap((id) => byId.get(id) ?? [])
}

async function barcodes(ctx: CatalogIndexCtx, productIds: number[]) {
  const rows = await inChunks(productIds, (ids) =>
    ctx.platform.db
      .select({ id: productVariants.publicId, barcode: productVariants.barcode })
      .from(productVariants)
      .where(and(inArray(productVariants.productId, ids), isNotNull(productVariants.barcode))),
  )
  return new Map(rows.map((row) => [row.id, row.barcode]))
}

function variantItems(
  ctx: CatalogIndexCtx,
  row: { data: unknown; productType: string | null; googleCategory: string | null },
  codes: ReadonlyMap<string, string | null>,
): FeedItem[] {
  const view = row.data as View
  const valueName = (option: string, value: string) =>
    view.options.find((o) => o.code === option)?.values.find((v) => v.code === value)?.name ?? value
  return view.variants.map((v) => {
    const image = v.images[0] ?? view.images[0]
    return {
      product: view.product,
      variant: v.id,
      slug: view.slug,
      name: view.name,
      options:
        view.variants.length > 1
          ? Object.entries(v.options)
              .map(([option, value]) => valueName(option, value))
              .join(" / ")
          : "",
      choice:
        view.variants.length > 1
          ? Object.fromEntries(
              view.options.flatMap(({ code }) => {
                const value = v.options[code]
                return value === undefined ? [] : [[code, value]]
              }),
            )
          : {},
      sku: v.sku,
      brand: view.vendor ?? null,
      description: view.description ?? null,
      productType: row.productType,
      googleCategory: row.googleCategory,
      barcode: codes.get(v.id) ?? null,
      price: v.prices[0]?.amount ?? null,
      was: v.prices[0]?.was ?? null,
      currency: view.price.currency,
      stockBucket: v.stock,
      image: image ? imageView(ctx.platform.storage, image) : null,
    }
  })
}
