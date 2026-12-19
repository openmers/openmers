import { describe, expect, it } from "vitest"
import { decodeProductCursor, encodeProductCursor } from "./cursor"

describe("product cursor", () => {
  it("round-trips a cursor", () => {
    const cursor = { updatedAt: 1_700_000_000_000, publicId: "prd_01AB" }
    expect(decodeProductCursor(encodeProductCursor(cursor))).toEqual(cursor)
  })

  it("rejects malformed and non-numeric cursors", () => {
    for (const value of ["", "abc", "12", ":prd_1", "12:", "1e3:prd_1", "-1:prd_1", "12:prd-1"]) {
      expect(() => decodeProductCursor(value), value).toThrow(
        expect.objectContaining({ code: "INVALID_INPUT" }),
      )
    }
    expect(() => decodeProductCursor(`1:${"a".repeat(65)}`)).toThrow()
    expect(() => decodeProductCursor(`${"1".repeat(17)}:prd_1`)).toThrow()
  })

  it("accepts a 16-digit timestamp, rounding past the safe integer range", () => {
    expect(decodeProductCursor("9007199254740991:p").updatedAt).toBe(Number.MAX_SAFE_INTEGER)
    // Current behaviour: digits beyond 2^53 lose precision instead of being rejected.
    expect(decodeProductCursor("9999999999999999:p").updatedAt).toBe(10_000_000_000_000_000)
  })
})
