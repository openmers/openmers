import { describe, expect, it } from "vitest"
import { decodeNoPriceCursor } from "./listNoPriceVariants"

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
