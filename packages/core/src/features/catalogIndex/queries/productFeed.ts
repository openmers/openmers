import { catalogIndex, products, productView } from "@openmers/db"
import { and, asc, eq, gt } from "drizzle-orm"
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
  sku: string
  brand: string | null
  /** Single-unit price of the default list; `null` for price on request. */
  price: number | null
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
  images: StoredImage[]
  options: { code: string; values: { code: string; name: string }[] }[]
  price: { currency: string }
  variants: {
    id: string
    sku: string
    options: Record<string, string>
    prices: { amount: number }[]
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
    .select({ id: catalogIndex.variantId, data: productView.data })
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
  return {
    items: page.flatMap((row) => variantItems(ctx, row.data as View)),
    nextCursor: rows.length > limit && last ? String(last.id) : null,
  }
}

function variantItems(ctx: CatalogIndexCtx, view: View): FeedItem[] {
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
      sku: v.sku,
      brand: view.vendor ?? null,
      price: v.prices[0]?.amount ?? null,
      currency: view.price.currency,
      stockBucket: v.stock,
      image: image ? imageView(ctx.platform.storage, image) : null,
    }
  })
}
