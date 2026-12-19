import { describe, expect, it } from "vitest"
import { cartErrorMessage, marketCartNotice, reorderNotice, toCartModel } from "./cartView"

describe("cartView helpers", () => {
  it("maps an absent cart to the empty state", () => {
    expect(toCartModel(null, "en")).toBeNull()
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

  it("warns only when the market currency differs from the cart", () => {
    expect(marketCartNotice("USD", "USD")).toBeNull()
    expect(marketCartNotice(null, "EUR")).toBeNull()
    expect(marketCartNotice("USD", "EUR")).toBe(
      "Your cart stays in USD. Start a new cart to switch.",
    )
  })
})
