import { describe, expect, it, vi } from "vitest"
import type { LoadedCart } from "./current"
import { cartView } from "./view"

vi.mock("@openmers/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openmers/core")>()),
  cartImageLinks: async () => new Map(),
}))

const ctx = { platform: {} as never, now: 0 }

function loaded(methodId: number | null): LoadedCart {
  return {
    config: {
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
      shipping: { methodId, options: [], gross: 0 },
    },
  } as unknown as LoadedCart
}

describe("cartView", () => {
  it("returns a null cart when nothing is loaded", async () => {
    expect(await cartView(ctx, null, 1)).toEqual({ cart: null })
  })

  it("marks unpriced lines unavailable with null amounts and a reason", async () => {
    const view = await cartView(ctx, loaded(5), 1)
    const [priced, noPrice, notSellable] = view.cart?.lines ?? []
    expect(priced).toMatchObject({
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
    const view = await cartView(ctx, loaded(null), 1)
    expect(view.cart?.shippingMethod).toBeNull()
  })
})
