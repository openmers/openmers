import { describe, expect, it } from "vitest"
import { decodePromotionCursor, encodePromotionCursor } from "./cursor"
import { PromotionAdminError } from "./types"

describe("promotion cursor", () => {
  it("round trips updatedAt and publicId", () => {
    const cursor = { updatedAt: 1_700_000_000_000, publicId: "prm_Ab9" }
    expect(decodePromotionCursor(encodePromotionCursor(cursor))).toEqual(cursor)
  })

  it.each([
    "",
    "123",
    ":prm_1",
    "123:",
    "-1:prm_1",
    "1.5:prm_1",
    "12345678901234567:prm_1",
    `1:${"a".repeat(65)}`,
    "1:prm-1",
    "1:prm_1:extra",
  ])("rejects malformed cursor %j", (value) => {
    expect(() => decodePromotionCursor(value)).toThrow(PromotionAdminError)
  })
})
