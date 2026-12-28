import { htmlToText } from "./htmlText"
import { buildPath } from "./routes"
import { xmlEscape } from "./sitemap"
import { variantAddresses } from "./variantAddress"

// Product feed (Google Merchant style RSS 2.0) builders. Pure functions: the Astro endpoint
// pages the public catalog and passes plain data; this module only formats.

export type ProductStockBucket = "out" | "low" | "in_stock"

/** One sellable variant, as its product page shows it. */
export type ProductFeedItem = {
  slug: string
  sku: string
  product: string
  variant: string
  /** The product has other variants: the item links to this one and names its options. */
  grouped: boolean
  options: string
  /** Query that opens the page on this variant. */
  query: string
  name: string
  imageUrl: string | null
  brand: string | null
  /** HTML of the product page. */
  description: string | null
  productType: string | null
  googleCategory: string | null
  barcode: string | null
  /** Integer minor units, or `null` for price on request. */
  price: number | null
  /** Price before the discount; `null` when it is not reduced. */
  was: number | null
  currency: string
  stockBucket: ProductStockBucket
}

export type ProductFeedOptions = {
  origin: string
  lang: string
  defaultLang: string
  title: string
  description: string
}

type FeedVariant = {
  product: string
  variant: string
  stockBucket: ProductStockBucket
  choice: Record<string, string>
}

/** Query of every variant whose product has others, by variant id: the address its page links to. */
export function feedQueries(items: readonly FeedVariant[]): Map<string, string> {
  const products = new Map<string, FeedVariant[]>()
  for (const item of items)
    products.set(item.product, [...(products.get(item.product) ?? []), item])
  const out = new Map<string, string>()
  for (const group of products.values()) {
    if (group.length < 2) continue
    const variants = group.map((item) => ({
      id: item.variant,
      inStock: item.stockBucket !== "out",
      options: item.choice,
    }))
    const codes = [...new Set(group.flatMap((item) => Object.keys(item.choice)))]
    const addresses = variantAddresses(variants, codes)
    for (const variant of variants) out.set(variant.id, addresses.queryOf(variant))
  }
  return out
}

const MAX_DESCRIPTION = 5000

// XML 1.0 allows TAB, LF and CR; the rest of the C0 range, plus FFFE/FFFF, are invalid.
function stripInvalidXml(value: string): string {
  let out = ""
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0
    const control = code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d
    if (!control && code !== 0xfffe && code !== 0xffff) out += char
  }
  return out
}

function text(value: string, max = Number.POSITIVE_INFINITY): string {
  return xmlEscape(stripInvalidXml(value).slice(0, max))
}

/** Real currency exponent from `Intl`, so 0-decimal (JPY) and 3-decimal (KWD) stay correct. */
export function currencyDigits(currency: string): number {
  try {
    const options = new Intl.NumberFormat("en", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).resolvedOptions()
    return options.maximumFractionDigits ?? 2
  } catch {
    return 2
  }
}

/** `1234, "TRY"` → `"12.34 TRY"`; `1234, "JPY"` → `"1234 JPY"`; `1234, "KWD"` → `"1.234 KWD"`. */
export function formatPrice(minorUnits: number, currency: string): string {
  const code = currency.toUpperCase()
  const digits = currencyDigits(code)
  return `${(minorUnits / 10 ** digits).toFixed(digits)} ${code}`
}

function absoluteUrl(origin: string, url: string): string {
  if (/^https?:\/\//i.test(url)) return url
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`
}

/** 8, 12, 13 or 14 digits whose last one checks the rest; a wrong one gets a product refused. */
export function isGtin(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false
  const digits = [...code].map(Number).reverse()
  const sum = digits.reduce((total, digit, i) => total + digit * (i % 2 === 0 ? 1 : 3), 0)
  return sum % 10 === 0
}

function availability(bucket: ProductStockBucket): string {
  return bucket === "out" ? "out_of_stock" : "in_stock"
}

/** RSS 2.0 with the Google Merchant namespace; one item per priced, linked variant. */
export function buildProductFeed(
  items: readonly ProductFeedItem[],
  options: ProductFeedOptions,
): string {
  const channelLink = `${options.origin}${buildPath({ lang: options.lang }, options.defaultLang)}`
  const lines: string[] = []
  for (const item of items) {
    // Price on request and missing slug cannot produce a valid feed item.
    if (item.price === null || item.slug.length === 0) continue
    const path = buildPath(
      { lang: options.lang, section: "products", slug: item.slug },
      options.defaultLang,
    )
    const query = item.grouped ? `?${item.query}` : ""
    const link = `${options.origin}${path}${query}`
    const id = item.sku.length > 0 ? item.sku : item.variant
    const title = item.options.length > 0 ? `${item.name} - ${item.options}` : item.name
    lines.push("    <item>")
    lines.push(`      <g:id>${text(id)}</g:id>`)
    if (item.grouped) {
      lines.push(`      <g:item_group_id>${text(item.product)}</g:item_group_id>`)
    }
    lines.push(`      <g:title>${text(title)}</g:title>`)
    const description = htmlToText(item.description ?? "") || item.name
    lines.push(`      <g:description>${text(description, MAX_DESCRIPTION)}</g:description>`)
    lines.push(`      <g:link>${text(link)}</g:link>`)
    if (item.imageUrl) {
      lines.push(
        `      <g:image_link>${text(absoluteUrl(options.origin, item.imageUrl))}</g:image_link>`,
      )
    }
    if (item.brand) lines.push(`      <g:brand>${text(item.brand)}</g:brand>`)
    if (item.barcode && isGtin(item.barcode)) lines.push(`      <g:gtin>${item.barcode}</g:gtin>`)
    if (item.googleCategory) {
      lines.push(
        `      <g:google_product_category>${text(item.googleCategory)}</g:google_product_category>`,
      )
    }
    if (item.productType) {
      lines.push(`      <g:product_type>${text(item.productType)}</g:product_type>`)
    }
    const money = (amount: number) => text(formatPrice(amount, item.currency))
    lines.push(`      <g:price>${money(item.was ?? item.price)}</g:price>`)
    if (item.was !== null) lines.push(`      <g:sale_price>${money(item.price)}</g:sale_price>`)
    lines.push(`      <g:availability>${availability(item.stockBucket)}</g:availability>`)
    lines.push("      <g:condition>new</g:condition>")
    lines.push("    </item>")
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "  <channel>",
    `    <title>${text(options.title)}</title>`,
    `    <link>${text(channelLink)}</link>`,
    `    <description>${text(options.description)}</description>`,
    ...lines,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n")
}
