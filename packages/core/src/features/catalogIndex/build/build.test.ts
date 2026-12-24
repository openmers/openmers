import { describe, expect, it } from "vitest"
import { buildIndexRows } from "./buildIndexRows"
import { buildIndex, buildProductView } from "./buildProductView"
import { resolveVariantImages } from "./resolveVariantImages"
import type { ProductSource, SourceAsset, SourceVariant } from "./types"

const img = (key: string) => ({ key, width: null, height: null, sizes: [] })
const variant = (id: number, over: Partial<SourceVariant> = {}): SourceVariant => ({
  id,
  publicId: `var_${id}`,
  sku: `SKU-${id}`,
  leadTimeDays: null,
  trackInventory: true,
  baseVariantId: null,
  unitFactor: 1,
  contents: [],
  channelIds: [1],
  optionValueIds: [],
  facetValueIds: [],
  collectionIds: [],
  ...over,
})

function source(over: Partial<ProductSource> = {}): ProductSource {
  return {
    id: 7,
    publicId: "prod_7",
    createdAt: 100,
    personalization: null,
    translations: [
      { lang: "tr", channelId: null, name: "Işık", slug: "isik", description: "<p>Güzel  lamba</p>" },
      { lang: "en", channelId: null, name: "Lamp", slug: "lamp", description: null },
    ].map((t) => ({ ...t, seoTitle: null, seoDescription: null })),
    variants: [
      variant(11, { facetValueIds: [3], collectionIds: [50], optionValueIds: [101] }),
      variant(10, { facetValueIds: [2], collectionIds: [50, 51] }),
      variant(12, { channelIds: [2] }),
    ],
    productFacetValueIds: [1, 9],
    facetValues: [
      { id: 1, facetCode: "brand", code: "acme", private: false, channelIds: [1], facetNames: {}, names: { tr: "Akme" } },
      { id: 2, facetCode: "color", code: "red", private: false, channelIds: [1], facetNames: {}, names: {} },
      { id: 3, facetCode: "color", code: "blue", private: false, channelIds: [1], facetNames: {}, names: {} },
      { id: 9, facetCode: "supplier", code: "x", private: true, channelIds: [1], facetNames: {}, names: {} },
    ],
    options: [],
    assets: [],
    channels: [{ id: 1, langs: ["tr", "en", "de"], defaultLang: "tr", currency: "TRY" }],
    prices: [
      { channelId: 1, variantId: 10, minQty: 1, amount: 500 },
      { channelId: 1, variantId: 10, minQty: 10, amount: 400 },
      { channelId: 1, variantId: 11, minQty: 1, amount: 900 },
      { channelId: 2, variantId: 11, minQty: 1, amount: 1 },
    ],
    available: { 1: { 10: 0, 11: 3 }, 2: { 11: 4 } },
    collectionChannels: { 50: [1], 51: [2] },
    collectionPublicIds: { 50: "col_50", 51: "col_51" },
    ...over,
  }
}

describe("buildIndexRows", () => {
  it("carries the price before a discount of the lowest price, not of a dearer one", () => {
    const channel = { id: 1, langs: ["en"], defaultLang: "en", currency: "USD" }
    const price = (variantId: number, amount: number, compareAtAmount: number | null) => ({
      channelId: 1, variantId, minQty: 1, amount, compareAtAmount,
    })
    const was = (...prices: ProductSource["prices"]) =>
      buildIndexRows(source({ prices }), channel).rows.map((row) => row.priceWas)
    expect(was(price(10, 500, 800), price(11, 900, 1000))).toEqual([800, 1000])
    expect(was(price(10, 500, null), price(11, 900, 1000))).toEqual([null, 1000])
    // not above the price: no discount
    expect(was(price(10, 500, 500), price(11, 900, 100))).toEqual([null, null])
    const view = buildProductView(source({ prices: [price(10, 500, 800)] }), channel, "en")
    expect(view?.data).toMatchObject({
      price: { min: 500, was: 800 },
      variants: [{ prices: [{ amount: 500, was: 800 }] }, { prices: [] }],
    })
  })

  it("one row per channel variant and language, borrowed texts included; group_first on the lowest id", () => {
    const { rows } = buildIndexRows(source(), { id: 1, langs: ["tr", "en", "de"], defaultLang: "tr", currency: "TRY" })
    expect(rows.map((r) => [r.lang, r.variantId, r.groupFirst])).toEqual([
      ["tr", 10, true],
      ["tr", 11, false],
      ["en", 10, true],
      ["en", 11, false],
      ["de", 10, true],
      ["de", 11, false],
    ])
    expect(rows.at(-1)?.slug).toBe("isik")
  })

  it("group_first carries the product range, others their own tier range", () => {
    const [first, second] = buildIndexRows(source(), source().channels[0] as never).rows
    expect(first).toMatchObject({ priceMin: 400, priceMax: 900, currency: "TRY" })
    expect(second).toMatchObject({ priceMin: 900, priceMax: 900 })
  })

  it("stock bucket per variant; untracked is in stock, a bundle divides its base", () => {
    const s = source({
      variants: [variant(10), variant(11, { trackInventory: false }), variant(13, { baseVariantId: 20, unitFactor: 12 })],
      available: { 1: { 10: 0, 20: 25 } },
    })
    const rows = buildIndexRows(s, { id: 1, langs: ["en"], defaultLang: "en", currency: "TRY" }).rows
    expect(rows.map((r) => r.stockBucket)).toEqual(["out", "in_stock", "low"])
  })

  it("uses the channel low-stock threshold for the bucket", () => {
    const rows = buildIndexRows(
      source(),
      { id: 1, langs: ["en"], defaultLang: "en", currency: "TRY" },
      { low: 2 },
    ).rows
    expect(rows.map((r) => r.stockBucket)).toEqual(["out", "in_stock"])
  })

  it("private facets excluded; match rows point at the group_first variant", () => {
    const built = buildIndexRows(source(), { id: 1, langs: ["en"], defaultLang: "en", currency: "TRY" })
    expect(built.rows[0]?.facetValueIds).toEqual([1, 2, 3])
    expect(built.rows[1]?.facetValueIds).toEqual([1, 3])
    expect(built.facets).toEqual([1, 2, 3].map((id) => ({ channelId: 1, id, variantId: 10 })))
    // collection 51 is not visible in channel 1
    expect(built.collections).toEqual([{ channelId: 1, id: 50, variantId: 10 }])
  })

  it("writes the product sales rank on the card row only; unsold means null", () => {
    const ranked = buildIndexRows(
      source({ salesRanks: { 1: 3, 2: 7 } }),
      { id: 1, langs: ["en"], defaultLang: "en", currency: "TRY" },
    ).rows
    expect(ranked.map((r) => r.salesRank)).toEqual([3, null])
    const other = buildIndexRows(source(), {
      id: 1,
      langs: ["en"],
      defaultLang: "en",
      currency: "TRY",
    }).rows
    expect(other[0]?.salesRank).toBeNull()
  })

  it("only the group_first row has folded FTS text with every SKU", () => {
    const rows = buildIndexRows(source(), { id: 1, langs: ["tr"], defaultLang: "tr", currency: "TRY" }).rows
    expect(rows[0]?.fts).toEqual({
      name: "isik",
      sku: "sku-10 sku-11",
      facetText: "akme red blue",
      descriptionExcerpt: "guzel lamba",
    })
    expect(rows[0]?.sortName).toBe("isik")
    expect(rows[1]?.fts).toBeNull()
  })
})

describe("resolveVariantImages", () => {
  const assets: SourceAsset[] = [
    { variantId: null, optionValueId: null, position: 1, image: img("gallery-b") },
    { variantId: null, optionValueId: null, position: 0, image: img("gallery-a") },
    { variantId: null, optionValueId: 101, position: 0, image: img("red") },
    { variantId: 11, optionValueId: null, position: 0, image: img("own") },
  ]
  it("variant → option value → product gallery", () => {
    expect(resolveVariantImages(assets, { id: 11, optionValueIds: [101] })).toEqual([img("own")])
    expect(resolveVariantImages(assets, { id: 12, optionValueIds: [101] })).toEqual([img("red")])
    expect(resolveVariantImages(assets, { id: 12, optionValueIds: [] })).toEqual([
      img("gallery-a"),
      img("gallery-b"),
    ])
  })
})

describe("buildProductView", () => {
  it("hreflang, public facets, variant tiers; no private facet or internal id", () => {
    const view = buildProductView(source(), source().channels[0] as never, "en")
    expect(view).toMatchObject({ channelId: 1, lang: "en", slug: "lamp", productId: 7 })
    expect(view?.data).toMatchObject({
      product: "prod_7",
      hreflang: [
        { lang: "tr", slug: "isik" },
        { lang: "en", slug: "lamp" },
      ],
      // collection 51 is not visible in channel 1, so only the first channel-visible one remains
      collections: ["col_50"],
      price: { min: 400, max: 900, currency: "TRY" },
    })
    const json = JSON.stringify(view?.data)
    expect(json).not.toContain("supplier")
    expect(json).toContain('"prices":[{"minQty":1,"amount":500},{"minQty":10,"amount":400}]')
  })

  it("shows the default language where a translation is missing, outside hreflang", () => {
    const built = buildIndex(source())
    expect(built.views.map((v) => [v.lang, v.slug, v.fallback])).toEqual([
      ["tr", "isik", false],
      ["en", "lamp", false],
      ["de", "isik", true],
    ])
    expect(built.views[2]?.data.hreflang).toEqual(built.views[0]?.data.hreflang)
    expect(buildProductView(source(), { id: 3, langs: ["en"], defaultLang: "en", currency: "USD" }, "en")).toBeNull()
  })
})
