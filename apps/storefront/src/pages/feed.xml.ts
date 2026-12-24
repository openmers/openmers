import type { APIRoute } from "astro"
import { createShopApi, getChannelInfo } from "../lib/api"
import { buildProductFeed, type ProductFeedItem } from "../lib/productFeed"
import { siteOrigin } from "../lib/siteOrigin"

const PAGE = 100
const MAX_ITEMS = 20_000

const xml = (body: string) =>
  new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=900",
    },
  })

/** `/feed.xml[?lang=]`: Google Merchant style RSS 2.0 with one item per variant. */
export const GET: APIRoute = async ({ url, request }) => {
  const info = await getChannelInfo()
  const lang = url.searchParams.get("lang") ?? info.defaultLang
  if (!info.langs.includes(lang)) return new Response(null, { status: 404 })

  const api = createShopApi(lang)
  const items: ProductFeedItem[] = []
  let cursor: string | undefined
  while (items.length < MAX_ITEMS) {
    const page = await api.catalog.feed({ cursor, limit: PAGE })
    const variants = new Map<string, number>()
    for (const { product } of page.items) variants.set(product, (variants.get(product) ?? 0) + 1)
    for (const item of page.items) {
      items.push({
        slug: item.slug,
        sku: item.sku,
        product: item.product,
        variant: item.variant,
        grouped: (variants.get(item.product) ?? 0) > 1,
        options: item.options,
        name: item.name,
        imageUrl: item.image?.url ?? null,
        brand: item.brand,
        description: item.description,
        productType: item.productType,
        googleCategory: item.googleCategory,
        barcode: item.barcode,
        price: item.price,
        was: item.was,
        currency: item.currency,
        stockBucket: item.stockBucket,
      })
    }
    if (items.length >= MAX_ITEMS) {
      items.length = MAX_ITEMS
      break
    }
    if (!page.nextCursor) break
    cursor = page.nextCursor
  }

  return xml(
    buildProductFeed(items, {
      origin: siteOrigin(request),
      lang,
      defaultLang: info.defaultLang,
      title: `${info.name?.trim() || "Product feed"} (${lang})`,
      description: "Product feed",
    }),
  )
}
