import { describe, expect, it } from "vitest"
import {
  buildProductFeed,
  formatPrice,
  type ProductFeedItem,
  type ProductFeedOptions,
} from "./productFeed"

const options: ProductFeedOptions = {
  origin: "https://shop.test",
  lang: "tr",
  defaultLang: "tr",
  title: "Feed & more",
  description: "Products <all>",
}

function item(overrides: Partial<ProductFeedItem> = {}): ProductFeedItem {
  return {
    slug: "masa lambası",
    sku: "SKU-1",
    product: "prd_1",
    variant: "var_1",
    grouped: false,
    options: "",
    query: "",
    name: "Masa Lambası",
    imageUrl: "https://cdn.test/lamp.jpg",
    brand: null,
    description: null,
    productType: null,
    googleCategory: null,
    barcode: null,
    price: 1234,
    was: null,
    currency: "TRY",
    stockBucket: "in_stock",
    ...overrides,
  }
}

describe("formatPrice", () => {
  it("uses the currency's real exponent", () => {
    expect(formatPrice(1234, "TRY")).toBe("12.34 TRY")
    expect(formatPrice(1234, "JPY")).toBe("1234 JPY")
    expect(formatPrice(1234, "KWD")).toBe("1.234 KWD")
  })
})

describe("buildProductFeed", () => {
  it("emits an RSS 2.0 channel with the Google Merchant namespace", () => {
    const xml = buildProductFeed([item()], options)
    expect(xml).toContain('<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">')
    expect(xml).toContain("<title>Feed &amp; more</title>")
    expect(xml).toContain("<description>Products &lt;all&gt;</description>")
    expect(xml).toContain("<g:condition>new</g:condition>")
    expect(xml).toContain("<g:price>12.34 TRY</g:price>")
  })

  it("names the barcode, categories, description and the price before a discount", () => {
    const xml = buildProductFeed(
      [
        item({
          description: "<p>Warm <b>light</b></p>",
          productType: "Lamp",
          googleCategory: "Home & Garden > Lighting",
          barcode: "4006381333931",
          was: 2000,
        }),
      ],
      options,
    )
    expect(xml).toContain("<g:description>Warm light</g:description>")
    expect(xml).toContain("<g:product_type>Lamp</g:product_type>")
    expect(xml).toContain("Home &amp; Garden &gt; Lighting</g:google_product_category>")
    expect(xml).toContain("<g:gtin>4006381333931</g:gtin>")
    expect(xml).toContain("<g:price>20.00 TRY</g:price>")
    expect(xml).toContain("<g:sale_price>12.34 TRY</g:sale_price>")
    // an own number, or one with a typing mistake, is no barcode
    for (const barcode of ["MUG-1", "4006381333930"]) {
      expect(buildProductFeed([item({ barcode })], options)).not.toContain("g:gtin")
    }
  })

  it("escapes text and strips invalid XML control characters", () => {
    const xml = buildProductFeed([item({ name: `A & B < C > "D" 'E'\u0001\u0000` })], options)
    expect(xml).toContain("<g:title>A &amp; B &lt; C &gt; &quot;D&quot; &apos;E&apos;</g:title>")
    expect(xml).not.toContain("\u0001")
    expect(xml).not.toContain("\u0000")
  })

  it("builds absolute links and image URLs", () => {
    const xml = buildProductFeed([item({ imageUrl: "/media/lamp.jpg" })], options)
    expect(xml).toContain("<g:link>https://shop.test/urunler/masa%20lambas%C4%B1</g:link>")
    expect(xml).toContain("<g:image_link>https://shop.test/media/lamp.jpg</g:image_link>")
  })

  it("names the brand only when there is one", () => {
    expect(buildProductFeed([item({ brand: "Işık & Co" })], options)).toContain(
      "<g:brand>Işık &amp; Co</g:brand>",
    )
    expect(buildProductFeed([item()], options)).not.toContain("g:brand")
  })

  it("omits the image when the card has none", () => {
    const xml = buildProductFeed([item({ imageUrl: null })], options)
    expect(xml).not.toContain("<g:image_link>")
  })

  it("maps the stock bucket to availability", () => {
    expect(buildProductFeed([item({ stockBucket: "out" })], options)).toContain(
      "<g:availability>out_of_stock</g:availability>",
    )
    expect(buildProductFeed([item({ stockBucket: "low" })], options)).toContain(
      "<g:availability>in_stock</g:availability>",
    )
  })

  it("skips items without a price or without a link", () => {
    const xml = buildProductFeed(
      [
        item({ sku: "KEEP" }),
        item({ sku: "NO-PRICE", price: null }),
        item({ sku: "NO-SLUG", slug: "" }),
      ],
      options,
    )
    expect(xml.match(/<item>/g)).toHaveLength(1)
    expect(xml).toContain("<g:id>KEEP</g:id>")
    expect(xml).not.toContain("NO-PRICE")
    expect(xml).not.toContain("NO-SLUG")
  })

  it("falls back to the variant id when the sku is empty", () => {
    const xml = buildProductFeed([item({ sku: "", variant: "var_9" })], options)
    expect(xml).toContain("<g:id>var_9</g:id>")
  })

  it("links a variant of a product with several to that variant", () => {
    const xml = buildProductFeed(
      [item({ grouped: true, options: "Red / M", query: "color=red&size=m" })],
      options,
    )
    expect(xml).toContain("<g:title>Masa Lambası - Red / M</g:title>")
    expect(xml).toContain("<g:item_group_id>prd_1</g:item_group_id>")
    expect(xml).toContain("?color=red&amp;size=m</g:link>")
    expect(buildProductFeed([item()], options)).not.toContain("item_group_id")
  })
})
