import { describe, expect, it } from "vitest"
import { parseRateBp } from "./TaxRateDialog"

describe("parseRateBp", () => {
  it("rejects more than two decimal places instead of rounding", () => {
    expect(parseRateBp("8.875")).toEqual({ error: "Use at most 2 decimal places." })
    expect(parseRateBp("1.005")).toEqual({ error: "Use at most 2 decimal places." })
  })

  it("parses percent to basis points without float multiply", () => {
    expect(parseRateBp("8.88")).toEqual({ rateBp: 888 })
    expect(parseRateBp("18")).toEqual({ rateBp: 1800 })
    expect(parseRateBp("0.5")).toEqual({ rateBp: 50 })
    expect(parseRateBp("5,5")).toEqual({ rateBp: 550 })
  })

  it("rejects malformed and out-of-range input", () => {
    expect(parseRateBp("abc")).toEqual({ error: "Enter a rate like 19 or 5.5." })
    expect(parseRateBp("100.01")).toEqual({ error: "Enter a rate between 0 and 100." })
  })
})
