import { describe, expect, it } from "vitest"
import { resolvePublishedAt } from "./publishDate"

describe("resolvePublishedAt", () => {
  it("uses the explicit value over the stored one, including explicit null", () => {
    expect(resolvePublishedAt("published", 100, 200, 300)).toBe(200)
    expect(resolvePublishedAt("draft", 100, null, 300)).toBeNull()
    expect(resolvePublishedAt("published", 100, null, 300)).toBe(300)
    expect(resolvePublishedAt("published", 100, 0, 300)).toBe(0)
  })

  it("falls back to the stored value when the explicit value is undefined", () => {
    expect(resolvePublishedAt("published", 100, undefined, 300)).toBe(100)
    expect(resolvePublishedAt("draft", 100, undefined, 300)).toBe(100)
    expect(resolvePublishedAt("draft", null, undefined, 300)).toBeNull()
  })

  it("stamps now only when publishing a record with no date", () => {
    expect(resolvePublishedAt("published", null, undefined, 300)).toBe(300)
    expect(resolvePublishedAt("draft", null, undefined, 300)).toBeNull()
  })
})
