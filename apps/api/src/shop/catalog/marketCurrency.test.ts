import { createPriceList, reindexProduct, setPrices } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

type Harness = Awaited<ReturnType<typeof harness>>

function adminCtx(h: Harness) {
  return {
    platform: h.platform,
    channel: h.channel,
    actor: {
      type: "admin" as const,
      id: 1,
      permissions: new Set<string>(["products:write", "prices:write"]),
    },
    now: NOW,
    requestId: "req_market",
    lang: "en",
  }
}

async function seed(h: Harness, pricesByCurrency: Record<string, number | null>) {
  // Enable EUR on the channel before the first request loads the channel snapshot.
  h.sqlite.write.prepare("UPDATE channels SET currencies = ?").run(JSON.stringify(["USD", "EUR"]))
  const ctx = adminCtx(h)
  const variant = h.sqlite.write
    .prepare("SELECT public_id FROM product_variants LIMIT 1")
    .pluck()
    .get() as string
  for (const [currency, amount] of Object.entries(pricesByCurrency)) {
    const list = await createPriceList(ctx, {
      name: `Base ${currency}`,
      currency,
      type: "base",
      includesTax: false,
    })
    if (amount !== null) {
      await setPrices(ctx, {
        priceListPublicId: list.publicId,
        items: [{ variantPublicId: variant, amount }],
      })
    }
  }
  await reindexProduct(h.platform, h.product)
}

async function read(h: Harness, currency?: string) {
  const headers: Record<string, string> = currency ? { "x-openmers-currency": currency } : {}
  const list = (await (await h.get("list?limit=2", headers)).json()) as {
    items: { priceMin: number | null; priceMax: number | null; currency: string }[]
  }
  const page = (await (await h.get("product?slug=desk-lamp", headers)).json()) as {
    product: {
      price: { min: number | null; max: number | null; currency: string }
      variants: { prices: { amount: number; currency?: string }[] }[]
    }
  }
  return {
    card: list.items[0],
    productPrice: page.product.price,
    variantPrice: page.product.variants[0]?.prices[0],
  }
}

describe("catalog market currency", () => {
  it("shows the market currency price on cards and the product page when it exists", async () => {
    const h = await harness()
    await seed(h, { USD: 1000, EUR: 1500 })
    const eur = await read(h, "EUR")
    expect(eur.card).toMatchObject({ priceMin: 1500, priceMax: 1500, currency: "EUR" })
    expect(eur.productPrice).toMatchObject({ min: 1500, max: 1500, currency: "EUR" })
    expect(eur.variantPrice).toMatchObject({ amount: 1500, currency: "EUR" })
  })

  it("falls back to the channel currency price when the market currency has none", async () => {
    const h = await harness()
    await seed(h, { USD: 1000, EUR: null })
    const eur = await read(h, "EUR")
    expect(eur.card).toMatchObject({ priceMin: 1000, priceMax: 1000, currency: "USD" })
    expect(eur.productPrice).toMatchObject({ min: 1000, max: 1000, currency: "USD" })
    expect(eur.variantPrice).toMatchObject({ amount: 1000, currency: "USD" })
  })

  it("leaves prices unchanged when no market currency is requested", async () => {
    const h = await harness()
    await seed(h, { USD: 1000, EUR: 1500 })
    const base = await read(h)
    expect(base.card).toMatchObject({ priceMin: 1000, priceMax: 1000, currency: "USD" })
    expect(base.productPrice).toMatchObject({ min: 1000, max: 1000, currency: "USD" })
    expect(base.variantPrice).toMatchObject({ amount: 1000 })
  })
})
