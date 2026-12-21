import { describe, expect, it } from "vitest"
import { fromStripeAmount, toStripeAmount } from "./money"

describe("Stripe amounts", () => {
  it.each([
    ["USD", 1099, 1099],
    ["TRY", 1050, 1050],
    ["JPY", 500, 500],
    ["KWD", 5120, 5120],
    // stored without decimals, but Stripe still takes them as two-decimal amounts
    ["ISK", 5, 500],
    ["UGX", 5, 500],
  ])("%s %i is sent as %i and read back unchanged", (currency, stored, sent) => {
    expect(toStripeAmount(stored, currency)).toBe(sent)
    expect(fromStripeAmount(sent, currency.toLowerCase())).toBe(stored)
  })

  it("refuses amounts it would have to round", () => {
    expect(() => toStripeAmount(5123, "KWD")).toThrow("must end in 0")
    expect(() => fromStripeAmount(550, "ISK")).toThrow("cannot be expressed")
  })
})
