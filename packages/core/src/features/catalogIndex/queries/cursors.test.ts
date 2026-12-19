import { describe, expect, it } from "vitest"
import { decodePostCursor, encodePostCursor } from "./posts"
import { decodeCursor } from "./sitemap"

const MAX = { publishedAt: Number.MAX_SAFE_INTEGER, id: Number.MAX_SAFE_INTEGER }

describe("decodePostCursor", () => {
  it("round-trips an encoded cursor", () => {
    expect(decodePostCursor(encodePostCursor(1_700_000_000_000, 42))).toEqual({
      publishedAt: 1_700_000_000_000,
      id: 42,
    })
  })

  it("falls back to the first page for malformed, non-numeric or 16-digit cursors", () => {
    for (const value of ["", "abc", "1", "1:", ":1", "a:1", "1:b", "-1:2", "1:2:3"]) {
      expect(decodePostCursor(value), value).toEqual(MAX)
    }
    expect(decodePostCursor(`${"1".repeat(16)}:1`)).toEqual(MAX)
    expect(decodePostCursor(`1:${"1".repeat(16)}`)).toEqual(MAX)
    expect(decodePostCursor(`${"9".repeat(15)}:1`).publishedAt).toBe(999_999_999_999_999)
  })
})

describe("sitemap decodeCursor", () => {
  it("passes undefined through and parses up to 15 digits", () => {
    expect(decodeCursor(undefined)).toBeUndefined()
    expect(decodeCursor("0")).toBe(0)
    expect(decodeCursor("9".repeat(15))).toBe(999_999_999_999_999)
  })

  it("rejects empty, non-numeric and 16-digit cursors", () => {
    for (const value of ["", "abc", "-1", "1.5", "1e3", " 1", "9".repeat(16)]) {
      expect(() => decodeCursor(value), value).toThrow(
        expect.objectContaining({ code: "INVALID_INPUT" }),
      )
    }
  })
})
