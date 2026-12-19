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
    expect(() => decodeProductCursor(`${"1".repeat(16)}:prd_1`)).toThrow()
  })

  it("accepts a 15-digit timestamp and rejects 16 digits", () => {
    expect(decodeProductCursor(`${"9".repeat(15)}:p`).updatedAt).toBe(999_999_999_999_999)
    for (const value of ["9007199254740991:p", "9999999999999999:p"]) {
      expect(() => decodeProductCursor(value), value).toThrow(
        expect.objectContaining({ code: "INVALID_INPUT" }),
      )
    }
  })
})
