import { describe, expect, it } from "vitest"
import { CheckoutError } from "../types"
import { parseSnapshot } from "./snapshot"

describe("parseSnapshot", () => {
  it("throws a typed error for malformed JSON instead of a SyntaxError", () => {
    let caught: unknown
    try {
      parseSnapshot("{not json")
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(CheckoutError)
    expect(caught).toMatchObject({ code: "INVALID_INPUT" })
    expect(caught).not.toBeInstanceOf(SyntaxError)
  })

  it("throws a typed error for a non-object snapshot", () => {
    expect(() => parseSnapshot("null")).toThrow(CheckoutError)
    expect(() => parseSnapshot("[]")).toThrow(CheckoutError)
  })

  it("keeps valid parsing and defaults unchanged", () => {
    const parsed = parseSnapshot(
      JSON.stringify({
        currency: "USD",
        customerId: 7,
        lines: [],
        totals: { subtotal: 100, discount: 0, net: 100, tax: 20, gross: 120 },
      }),
    )
    expect(parsed.currency).toBe("USD")
    expect(parsed.customerId).toBe(7)
    expect(parsed.totals.gross).toBe(120)
    expect(parsed.companyId).toBeNull()
    expect(parsed.legalPages).toEqual({})
    expect(parsed.storeCredit).toBeNull()
  })
})
