import { describe, expect, it } from "vitest"
import { decodePostCursor, encodePostCursor } from "./posts"
import { decodeCursor } from "./sitemap"

describe("decodePostCursor", () => {
  it("round-trips an encoded cursor", () => {
    expect(decodePostCursor(encodePostCursor(1_700_000_000_000, 42))).toEqual({
      publishedAt: 1_700_000_000_000,
      id: 42,
    })
  })

  it("accepts up to 15 digits per part", () => {
    expect(decodePostCursor(`${"9".repeat(15)}:1`).publishedAt).toBe(999_999_999_999_999)
  })

  it("rejects malformed, non-numeric and 16-digit cursors", () => {
    for (const value of [
      "",
      "abc",
      "1",
      "1:",
      ":1",
      "a:1",
      "1:b",
      "-1:2",
      "1:2:3",
      `${"1".repeat(16)}:1`,
      `1:${"1".repeat(16)}`,
    ]) {
      expect(() => decodePostCursor(value), value).toThrow(
        expect.objectContaining({ code: "INVALID_INPUT" }),
      )
    }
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
