import { createProduct, reindexProduct } from "@openmers/core"
import { markets } from "@openmers/db"
import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

describe("shop catalog language", () => {
  it("x-openmers-lang selects the product language and channelInfo lists the channel", async () => {
    const h = await harness()
    const info = await h.get("channel-info")
    expect(info.status).toBe(200)
    expect(info.headers.get("cache-control")).toMatch(/^public,/)
    expect(await info.json()).toEqual({
      code: "main",
      name: null,
      currency: "USD",
      country: null,
      type: "b2c",
      defaultLang: "en",
      texts: {},
      addresses: { short: false, clashes: {} },
      langs: ["en", "tr"],
      markets: [],
      tipPercents: null,
      customerEvents: { askConsent: true, pixels: [] },
      checkoutFields: {
        company: "optional",
        addressLine2: "optional",
        phone: "optional",
        district: "optional",
        state: "optional",
        postalCode: "optional",
        taxId: "optional",
      },
      timezone: "UTC",
      closed: null,
      mediaOrigin: "https://media.test",
      apps: [],
      themeVars: {},
      themeDarkVars: {},
      themeAppearance: "light",
      sendsEmail: false,
      brand: { logoUrl: null, address: "", contactEmail: "", description: {} },
    })

    const tr = await h.get("product?slug=masa-lambasi", { "x-openmers-lang": "tr" })
    expect(tr.status).toBe(200)
    const trPage = (await tr.json()) as { product: { name: string } }
    expect(trPage.product.name).toBe("Masa Lambası")

    const en = await h.get("product?slug=desk-lamp", { "x-openmers-lang": "en" })
    expect(en.status).toBe(200)
    expect(((await en.json()) as { product: { name: string } }).product.name).toBe("Desk Lamp")
  })

  it("shows a market in the shop's language when its own was taken out", async () => {
    const h = await harness()
    const market = { channelId: 1, currency: "USD", enabled: true, createdAt: 1, updatedAt: 1 }
    await h.platform.db.insert(markets).values([
      { ...market, publicId: "mkt_tr", name: "Türkiye", lang: "tr", position: 0 },
      { ...market, publicId: "mkt_de", name: "Germany", lang: "de", position: 1 },
    ])
    const info = (await (await h.get("channel-info")).json()) as { markets: { lang: string }[] }
    expect(info.markets.map(({ lang }) => lang)).toEqual(["tr", "en"])
  })

  it("sells a product without a translation in the default language, out of search engines", async () => {
    const h = await harness()
    const permissions = new Set(["products:write"])
    const actor = { type: "admin" as const, id: 1, permissions }
    const ctx = { ...h, lang: "en", actor, now: Date.now(), requestId: "r" }
    const add = async (sku: string, lang: string, slug: string) => {
      const { publicId } = await createProduct(ctx, {
        status: "active",
        translations: [{ lang, name: sku, slug }],
        variants: [{ sku, taxCategoryCode: "std" }],
      })
      await reindexProduct(h.platform, publicId)
      return publicId
    }
    await add("MUG", "en", "mug")
    const page = async (slug: string, lang: string) =>
      // biome-ignore lint/suspicious/noExplicitAny: test reads nested response fields loosely
      ((await (await h.get(`product?slug=${slug}`, { "x-openmers-lang": lang })).json()) as any)
        .product
    expect(await page("mug", "tr")).toMatchObject({ name: "MUG", robots: "noindex" })
    expect(await page("mug", "en")).toMatchObject({ name: "MUG", robots: null })

    // a product really named so in Turkish owns the address, whichever is indexed last
    const kupa = await add("KUPA", "tr", "mug")
    expect(await page("mug", "tr")).toMatchObject({ product: kupa, robots: null })
    await reindexProduct(h.platform, (await page("mug", "en")).product)
    expect(await page("mug", "tr")).toMatchObject({ product: kupa })
  })
})
