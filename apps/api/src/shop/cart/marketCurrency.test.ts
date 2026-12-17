import { createPriceList, loadChannels, setPrices } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, NOW } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("cart market currency", () => {
  it("follows the market when empty and keeps its currency when it has lines", async () => {
    const h = await commerceHarness(closers)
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
    await setPrices(ctx, {
      priceListPublicId: eur.publicId,
      items: [{ variantPublicId: h.variant, amount: 1500 }],
    })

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
})
