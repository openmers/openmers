import { calculate } from "@openmers/core"
import { describe, expect, it, vi } from "vitest"
import {
  config,
  data,
  line,
  tenPercent,
} from "../../../../../packages/core/src/features/cart/calculate/calculate.fixtures"
import type { LoadedCart } from "./current"
import { cartView } from "./view"

vi.mock("@openmers/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openmers/core")>()),
  cartImageLinks: async () => new Map(),
  variantCards: async () => new Map([["var_a", { slug: "a-page", image: null }]]),
}))

const ctx = { platform: {} as never, now: 0 }

function loaded(methodId: number | null): LoadedCart {
  return {
    config: {
      promotions: new Map(),
      shippingMethods: [{ id: 5, publicId: "shp_5" }],
      payments: { forChannel: () => [] },
    },
    data: {
      cart: { id: 1, publicId: "crt_1", version: 1, currency: "USD", couponCodes: [] },
      lines: [
        { id: 10, variantPublicId: "var_a", lineKey: "a", name: "A", sku: "A", quantity: 1 },
        { id: 11, variantPublicId: "var_b", lineKey: "b", name: "B", sku: "B", quantity: 2 },
        { id: 12, variantPublicId: "var_c", lineKey: "c", name: "C", sku: "C", quantity: 1 },
      ],
    },
    totals: {
      lines: [{ lineId: 10, unitPrice: 500, amount: 500, discount: 0, tax: 100, gross: 600 }],
      unavailable: [
        { lineId: 11, reason: "NO_PRICE" },
        { lineId: 12, reason: "NOT_SELLABLE" },
      ],
      promotions: [],
      shipping: { methodId, options: [], gross: 0 },
    },
  } as unknown as LoadedCart
}

const SHOP = { id: 1, timezone: "UTC" }

describe("cartView", () => {
  it("returns a null cart when nothing is loaded", async () => {
    expect(await cartView(ctx, null, SHOP, "en")).toEqual({ cart: null })
  })

  it("marks unpriced lines unavailable with null amounts and a reason", async () => {
    const view = await cartView(ctx, loaded(5), SHOP, "en")
    const [priced, noPrice, notSellable] = view.cart?.lines ?? []
    expect(noPrice).toMatchObject({ slug: null, thumb: null })
    expect(priced).toMatchObject({
      slug: "a-page",
      thumb: null,
      available: true,
      reason: null,
      unitPrice: 500,
      amount: 500,
      discount: 0,
      tax: 100,
      gross: 600,
    })
    expect(noPrice).toMatchObject({
      variant: "var_b",
      available: false,
      reason: "NO_PRICE",
      unitPrice: null,
      amount: null,
      discount: null,
      tax: null,
      gross: null,
    })
    expect(notSellable).toMatchObject({
      variant: "var_c",
      available: false,
      reason: "NOT_SELLABLE",
      unitPrice: null,
      gross: null,
    })
    expect(view.cart?.shippingMethod).toBe("shp_5")
  })

  it("has no shipping method when methodId is null", async () => {
    const view = await cartView(ctx, loaded(null), SHOP, "en")
    expect(view.cart?.shippingMethod).toBeNull()
  })

  it.each([
    ["added on top", false],
    ["already in the prices", true],
  ])("rows add up to the total when tax is %s", async (_name, includesTax) => {
    // 10% off the lines and 1.00 off the shipping fee
    const base = config([tenPercent(100)])
    const calc = { ...base, channel: { ...base.channel, pricesIncludeTax: includesTax } }
    const cart = data([line(1), line(2, { quantity: 3 })])
    cart.prices = cart.prices.map((price) => ({ ...price, includesTax }))
    const totals = calculate(cart, calc)
    const view = await cartView(
      ctx,
      {
        config: {
          promotions: new Map(),
          shippingMethods: [{ id: 5, publicId: "shp_5", zoneId: 1, channelIds: [1] }],
          payments: { forChannel: () => [] },
          tax: { zones: [{ id: 1, members: [{ country: "TR", region: null }] }] },
        },
        data: cart,
        totals,
      } as unknown as LoadedCart,
      SHOP,
      "en",
    )
    expect(view.cart?.deliveryCountries).toEqual(["TR"])
    const t = view.cart?.totals
    if (!t) throw new Error("no totals")
    expect(t.discount).toBeGreaterThan(100)
    expect(t.shipping).toBe(500)
    expect(t.tax).toBeGreaterThan(0)
    expect(t.taxAdded).toBe(includesTax ? 0 : t.tax)
    expect(t.subtotal - t.discount + t.shipping + t.taxAdded).toBe(t.gross)
  })
})
