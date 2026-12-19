import { describe, expect, it } from "vitest"
import { decodeShippingMethodCursor, encodeShippingMethodCursor } from "./cursor"

describe("shipping method cursor", () => {
  it("round-trips public fields", () => {
    const cursor = { updatedAt: 1_700_000_000_000, publicId: "shm_abc123" }
    expect(decodeShippingMethodCursor(encodeShippingMethodCursor(cursor))).toEqual(cursor)
  })

  it.each([
    "",
    "nope",
    "12:",
    ":shm_a",
    "12:shm-a",
    `${"1".repeat(17)}:shm_a`,
    `12:${"a".repeat(65)}`,
  ])("rejects %j with INVALID_INPUT", (value) => {
    expect(() => decodeShippingMethodCursor(value)).toThrow(
      expect.objectContaining({ code: "INVALID_INPUT" }),
    )
  })
})
