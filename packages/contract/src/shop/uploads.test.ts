import { describe, expect, it } from "vitest"
import { uploadCreateInput } from "./uploads"

const MAX = 10 * 1024 * 1024

describe("shop upload create input", () => {
  it("accepts 1 byte through the 10 MB cap", () => {
    expect(uploadCreateInput.parse({ mime: "image/png", bytes: 1 }).bytes).toBe(1)
    expect(uploadCreateInput.parse({ mime: "image/png", bytes: MAX }).bytes).toBe(MAX)
  })

  it("rejects empty, zero-byte and over-cap uploads", () => {
    expect(() => uploadCreateInput.parse({ mime: "image/png", bytes: 0 })).toThrow()
    expect(() => uploadCreateInput.parse({ mime: "image/png", bytes: MAX + 1 })).toThrow()
  })
})
