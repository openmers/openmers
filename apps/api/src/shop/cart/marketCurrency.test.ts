import { createPriceList, loadChannels, setPrices } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, NOW } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** Seeds a EUR base price list beside the harness's USD one. */
async function seedEur(h: Awaited<ReturnType<typeof commerceHarness>>, amount: number | null) {
  h.run("UPDATE channels SET currencies = ?", JSON.stringify(["USD", "EUR"]))
  const [channel] = await loadChannels(h.platform)
  if (!channel) throw new Error("no channel")
  const ctx = {
    platform: h.platform,
    api: "admin" as const,
    channel,
    lang: "en",
    currency: "USD",
    priceListIds: [],
    segment: "admin",
    actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
    now: NOW,
    requestId: "seed-eur",
  }
  const eur = await createPriceList(ctx, {
    name: "Base EUR",
    currency: "EUR",
    type: "base",
    includesTax: false,
  })
  if (amount !== null) {
    await setPrices(ctx, {
      priceListPublicId: eur.publicId,
      items: [{ variantPublicId: h.variant, amount }],
    })
  }
}

describe("cart market currency", () => {
  it("follows the market when empty and keeps its currency when it has lines", async () => {
    const h = await commerceHarness(closers)
    await seedEur(h, 1500)

    const c = h.client()
    const added = await c.call(
      "shop/cart/addLine",
      { variant: h.variant, quantity: 1 },
      { "x-openmers-currency": "EUR" },
    )
    expect(added.status).toBe(200)
    expect(added.json.cart.currency).toBe("EUR")
    expect(added.json.cart.lines[0].unitPrice).toBe(1500)

    const kept = await c.call("shop/cart/get", {}, { "x-openmers-currency": "USD" })
    expect(kept.json.cart.currency).toBe("EUR")

    const line = added.json.cart.lines[0]
    const removed = await c.call("shop/cart/removeLine", {
      variant: h.variant,
      lineKey: line.lineKey,
    })
    expect(removed.status).toBe(200)

    const empty = await c.call("shop/cart/get", {}, { "x-openmers-currency": "USD" })
    expect(empty.json.cart.currency).toBe("USD")
  })

  it("an empty cart switches to the market currency on the next read", async () => {
    const h = await commerceHarness(closers)
    await seedEur(h, 1500)

    const c = h.client()
    const added = await c.call(
      "shop/cart/addLine",
      { variant: h.variant, quantity: 1 },
      { "x-openmers-currency": "USD" },
    )
    const line = added.json.cart.lines[0]
    await c.call("shop/cart/removeLine", { variant: h.variant, lineKey: line.lineKey })

    const switched = await c.call("shop/cart/get", {}, { "x-openmers-currency": "EUR" })
    expect(switched.json.cart.currency).toBe("EUR")
  })

  it("moves a cart with lines when the shopper picks a market, and only then", async () => {
    const h = await commerceHarness(closers)
    await seedEur(h, 1500)
    const c = h.client()
    const usd = { "x-openmers-currency": "USD" }
    const eur = { "x-openmers-currency": "EUR" }
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 2 }, usd)

    expect((await c.call("shop/cart/get", {}, eur)).json.cart.currency).toBe("USD")
    expect((await c.call("shop/cart/followMarket", {}, eur)).status).toBe(200)
    const moved = await c.call("shop/cart/get", {}, usd)
    expect(moved.json.cart).toMatchObject({ currency: "EUR", totals: { subtotal: 3000 } })
  })

  it("keeps the currency when a line has no price in the picked market", async () => {
    const h = await commerceHarness(closers)
    await seedEur(h, null)
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    await c.call("shop/cart/followMarket", {}, { "x-openmers-currency": "EUR" })
    const kept = await c.call("shop/cart/get")
    expect(kept.json.cart).toMatchObject({ currency: "USD", lines: [{ available: true }] })
  })

  it("moves a cart with lines out of a currency the shop no longer sells in", async () => {
    const h = await commerceHarness(closers)
    await seedEur(h, 1500)
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 2 })
    h.run("UPDATE carts SET currency = 'GBP'")
    const moved = await c.call("shop/cart/get", {}, { "x-openmers-currency": "EUR" })
    expect(moved.json.cart).toMatchObject({ currency: "EUR", totals: { subtotal: 3000 } })
  })

  it("does nothing without a cart", async () => {
    const h = await commerceHarness(closers)
    const c = h.client()
    expect((await c.call("shop/cart/followMarket")).status).toBe(200)
    expect((await c.call("shop/cart/get")).json.cart).toBeNull()
  })

  it("a variant without a price in the market currency stays unpriced and refuses checkout", async () => {
    const h = await commerceHarness(closers)
    await seedEur(h, null)

    const c = h.client()
    const added = await c.call(
      "shop/cart/addLine",
      { variant: h.variant, quantity: 1 },
      { "x-openmers-currency": "EUR" },
    )
    expect(added.status).toBe(200)
    expect(added.json.cart.currency).toBe("EUR")
    expect(added.json.cart.lines[0]).toMatchObject({
      available: false,
      reason: "NO_PRICE",
      unitPrice: null,
      amount: null,
      discount: null,
      tax: null,
      gross: null,
    })

    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", email: "unpriced@example.com" },
      { "idempotency-key": "unpriced-key-0001", "x-openmers-currency": "EUR" },
    )
    expect(r.status).toBe(400)
    expect(r.json.code).toBe("INVALID_INPUT")
  })
})
