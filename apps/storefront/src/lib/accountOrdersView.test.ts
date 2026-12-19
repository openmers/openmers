import { describe, expect, it } from "vitest"
import { ORDER_DOCUMENT_HEADERS } from "./accountOrdersView"

describe("ORDER_DOCUMENT_HEADERS", () => {
  it("sandboxes the document and keeps it out of caches and indexes", () => {
    const csp = ORDER_DOCUMENT_HEADERS["content-security-policy"]
    expect(csp.split("; ")).toEqual([
      "sandbox",
      "default-src 'none'",
      "style-src 'unsafe-inline'",
      "img-src data: https:",
    ])
    expect(ORDER_DOCUMENT_HEADERS["cache-control"]).toBe("no-store")
    expect(ORDER_DOCUMENT_HEADERS["x-robots-tag"]).toBe("noindex")
    expect(ORDER_DOCUMENT_HEADERS["x-content-type-options"]).toBe("nosniff")
  })
})
