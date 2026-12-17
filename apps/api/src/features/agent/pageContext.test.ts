import { describe, expect, it } from "vitest"
import {
  appendElementMarker,
  appendPageMarker,
  elementMarker,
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

describe("element context marker", () => {
  it("formats one line and strips control characters, newlines and closing brackets", () => {
    expect(
      elementMarker({
        selector: "#buy\n\t\u0000",
        text: "Add ] to cart\r\nnow\u007f",
        path: "/products/prod_1\n]",
      }),
    ).toBe('[Store element selected: #buy text: "Add  to cartnow" on /products/prod_1]')
  })

  it("appends every time it is sent and strips both markers for display", () => {
    const element = { selector: "#buy", text: "Add to cart", path: "/products/prod_1" }
    const stored = appendElementMarker("change the button", element)
    expect(stored).toBe(
      'change the button\n\n[Store element selected: #buy text: "Add to cart" on /products/prod_1]',
    )
    expect(appendElementMarker("again", element)).toContain("[Store element selected:")
    const both = appendPageMarker(stored, "/products/prod_1")
    expect(lastPageMarker(both)).toBe("/products/prod_1")
    expect(stripPageMarker(both)).toBe("change the button")
  })
})
