import { describe, expect, it } from "vitest"
import {
  type CartData,
  cartErrorMessage,
  marketCartNotice,
  reorderNotice,
  toCartModel,
} from "./cartView"

describe("cartView helpers", () => {
  it("maps an absent cart to the empty state", () => {
    expect(toCartModel(null, "en")).toBeNull()
  })

  it("shows a dash instead of a price for unavailable lines", () => {
    const cart = {
      id: "crt_1",
      version: 1,
      currency: "USD",
      email: null,
      couponCodes: [],
      discounts: [],
      prepared: false,
      tipPercent: null,
      shippingAddress: null,
      billingAddress: null,
      shippingMethod: null,
      lines: [
        {
          variant: "var_a",
          lineKey: "a",
          name: "A",
          sku: "A",
          slug: "linen-shirt",
          thumb: { url: "/a.webp", width: 10, height: 10, srcset: null },
          quantity: 1,
          quantityRule: { min: 6, step: 3 },
          personalization: null,
          labels: {},
          images: {},
          available: true,
          reason: null,
          unitPrice: 500,
          amount: 500,
          discount: 0,
          tax: 100,
          gross: 600,
        },
        {
          variant: "var_b",
          lineKey: "b",
          name: "B",
          sku: "B",
          slug: null,
          thumb: null,
          quantity: 2,
          quantityRule: null,
          personalization: null,
          labels: {},
          images: {},
          available: false,
          reason: "NO_PRICE",
          unitPrice: null,
          amount: null,
          discount: null,
          tax: null,
          gross: null,
        },
      ],
      deliveryCountries: null,
      needsShipping: false,
      shippingOptions: [],
      paymentMethods: [],
      totals: {
        subtotal: 500,
        discount: 0,
        shipping: 0,
        tax: 100,
        taxAdded: 100,
        tip: 0,
        net: 500,
        gross: 600,
      },
    } as CartData
    const model = toCartModel(cart, "en", "tr")
    expect(model?.lines[0]?.unitPriceText).not.toBe("—")
    expect(model?.lines[0]).toMatchObject({
      href: "/en/products/linen-shirt?variant=var_a",
      image: { src: "/a.webp" },
      quantityRule: { text: "Order 6 or more, in steps of 3.", broken: true },
    })
    expect(model?.lines[1]).toMatchObject({
      href: null,
      image: null,
      available: false,
      unitPriceText: "—",
      lineTotalText: "—",
    })
  })

  it("shows tax as its own row only where it is added on top of the prices", () => {
    const totals = (t: { tax: number; taxAdded: number; gross: number }) =>
      toCartModel(
        {
          currency: "USD",
          couponCodes: [],
          discounts: [],
          tipPercent: null,
          lines: [],
          totals: { subtotal: 600, discount: 0, shipping: 0, tip: 0, net: 500, ...t },
        } as unknown as CartData,
        "en",
      )?.totals
    expect(totals({ tax: 100, taxAdded: 0, gross: 600 })).toMatchObject({
      taxAddedText: null,
      taxIncludedText: "$1.00",
    })
    expect(totals({ tax: 120, taxAdded: 120, gross: 720 })).toMatchObject({
      taxAddedText: "$1.20",
      taxIncludedText: null,
    })
  })

  it("maps known error codes and falls back for unknown or prototype keys", () => {
    expect(cartErrorMessage(null)).toBeNull()
    expect(cartErrorMessage("coupon_failed")).toBe("That coupon code was not accepted.")
    expect(cartErrorMessage("constructor")).toBe("Something went wrong. Please try again.")
  })

  it("builds the reorder notice from a sane skipped count only", () => {
    const notice = (query: string) => reorderNotice(new URLSearchParams(query))
    expect(notice("")).toBeNull()
    expect(notice("reordered=1")).toBe("Items from your order were added to your cart.")
    expect(notice("reordered=1&skipped=abc")).toBe("Items from your order were added to your cart.")
    expect(notice("reordered=1&skipped=1")).toBe(
      "1 item from your order could not be added to your cart.",
    )
    expect(notice("reordered=1&skipped=5000")).toBe(
      "999 items from your order could not be added to your cart.",
    )
  })

  it("names no shipping price until a method is chosen", () => {
    const cart = {
      currency: "USD",
      shippingMethod: null,
      couponCodes: [],
      discounts: [],
      tipPercent: null,
      lines: [{ slug: null, thumb: null, images: {}, quantity: 1, available: false }],
      totals: {
        subtotal: 0,
        discount: 0,
        shipping: 500,
        tax: 0,
        taxAdded: 0,
        tip: 0,
        net: 0,
        gross: 500,
      },
    }
    const shipping = (patch: object) =>
      toCartModel({ ...cart, ...patch } as never, "en")?.totals.shippingText
    expect(shipping({ needsShipping: true })).toBe("Not chosen yet")
    expect(shipping({ needsShipping: true, shippingMethod: "shm_1" })).toMatch(/\d/)
    expect(shipping({ needsShipping: false })).toMatch(/\d/)
  })

  it("warns only when the market currency differs from the cart", () => {
    expect(marketCartNotice("USD", "USD")).toBeNull()
    expect(marketCartNotice(null, "EUR")).toBeNull()
    expect(marketCartNotice("USD", "EUR")).toBe(
      "Your cart is in USD. Pick a market at the top to change it; every item needs a price there.",
    )
  })
})
