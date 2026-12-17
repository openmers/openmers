import { describe, expect, it } from "vitest"
import {
  appendPageMarker,
  lastPageMarker,
  pageMarker,
  sanitizePagePath,
  stripPageMarker,
} from "./pageContext"

describe("page context marker", () => {
  it("sanitizes control characters and newlines", () => {
    expect(sanitizePagePath("/products/prod_1\n\t\u0000\u007f")).toBe("/products/prod_1")
    expect(pageMarker("/orders/ord_1\r\n")).toBe("[Admin page open: /orders/ord_1]")
  })

  it("appends the marker once and strips it for display", () => {
    const stored = appendPageMarker("update this product", "/products/prod_1")
    expect(stored).toBe("update this product\n\n[Admin page open: /products/prod_1]")
    expect(lastPageMarker(stored)).toBe("/products/prod_1")
    expect(stripPageMarker(stored)).toBe("update this product")
  })
})
