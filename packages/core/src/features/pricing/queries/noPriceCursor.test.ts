import { describe, expect, it } from "vitest"
import {
  decodeNoPriceCursor,
  NO_PRICE_PAGE_DEFAULT,
  NO_PRICE_PAGE_MAX,
  noPricePageSize,
} from "./listNoPriceVariants"

describe("decodeNoPriceCursor", () => {
  it("parses up to 16 digits", () => {
    expect(decodeNoPriceCursor("0")).toBe(0)
    expect(decodeNoPriceCursor("42")).toBe(42)
    expect(decodeNoPriceCursor("9007199254740991")).toBe(Number.MAX_SAFE_INTEGER)
  })

  it("rejects malformed, non-numeric and 17-digit cursors", () => {
    for (const value of ["", "abc", "-1", "1.5", "1e3", " 1", "1:2", "1".repeat(17)]) {
      expect(() => decodeNoPriceCursor(value), value).toThrow(
        expect.objectContaining({ code: "INVALID_INPUT" }),
      )
    }
  })
})

describe("noPricePageSize", () => {
  it("truncates, clamps and falls back to the default for non-finite input", () => {
    expect(noPricePageSize(undefined)).toBe(NO_PRICE_PAGE_DEFAULT)
    expect(noPricePageSize(Number.NaN)).toBe(NO_PRICE_PAGE_DEFAULT)
    expect(noPricePageSize(Number.POSITIVE_INFINITY)).toBe(NO_PRICE_PAGE_DEFAULT)
    expect(noPricePageSize(10.9)).toBe(10)
    expect(noPricePageSize(0.5)).toBe(1)
    expect(noPricePageSize(-5)).toBe(1)
    expect(noPricePageSize(10_000)).toBe(NO_PRICE_PAGE_MAX)
  })
})
