import { describe, expect, it } from "vitest"
import { escapeHtml } from "./html"

describe("escapeHtml", () => {
  it("escapes all five characters", () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;",
    )
  })

  it("escapes each character once in a single pass", () => {
    // the `&` of a produced entity is never escaped again
    expect(escapeHtml("<")).toBe("&lt;")
    expect(escapeHtml("&amp;")).toBe("&amp;amp;")
  })
})
