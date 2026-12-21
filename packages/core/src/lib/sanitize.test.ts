import { describe, expect, it } from "vitest"
import { safeBody, sanitizeHtml } from "./sanitize"

describe("sanitizeHtml", () => {
  it("keeps allow-listed tags and plain text", () => {
    expect(sanitizeHtml("<p>Hello <strong>world</strong></p>")).toBe(
      "<p>Hello <strong>world</strong></p>",
    )
    expect(sanitizeHtml("Plain text")).toBe("Plain text")
    expect(sanitizeHtml("a < b")).toBe("a &lt; b")
  })

  it("drops script, event handlers, javascript URLs and svg", () => {
    expect(sanitizeHtml("<p>Hi</p><script>alert(1)</script>")).toBe("<p>Hi</p>")
    expect(sanitizeHtml('<img src="x" onerror="alert(1)" alt="a">')).toBe('<img src="x" alt="a">')
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).toBe(
      '<a rel="noopener noreferrer">x</a>',
    )
    expect(sanitizeHtml('<a href="java&#x09;script:alert(1)">x</a>')).toBe(
      '<a rel="noopener noreferrer">x</a>',
    )
    expect(sanitizeHtml('<svg onload="alert(1)"></svg><p>x</p>')).toBe("<p>x</p>")
    expect(sanitizeHtml('<iframe src="https://evil.test"></iframe><p>x</p>')).toBe("<p>x</p>")
  })

  it("forces rel noopener noreferrer and restricts styles", () => {
    expect(sanitizeHtml('<a href="https://ok.test" target="_blank" rel="x">x</a>')).toBe(
      '<a href="https://ok.test" target="_blank" rel="noopener noreferrer">x</a>',
    )
    expect(
      sanitizeHtml('<span style="color: red; text-align: center; position: fixed">x</span>'),
    ).toBe('<span style="color: red; text-align: center">x</span>')
  })

  it("is idempotent and leaves a legacy Markdown body alone", () => {
    const once = sanitizeHtml('<p>a &amp; b < c</p><a href="/x?a=1&b=2">x</a>')
    expect(sanitizeHtml(once)).toBe(once)
    expect(safeBody("> quote <b>x</b>")).toBe("> quote <b>x</b>")
    expect(safeBody("\n<p>x</p><script>1</script>")).toBe("\n<p>x</p>")
  })

  it("strips unknown tags but keeps their text", () => {
    expect(sanitizeHtml("<p><div>keep</div><custom>me</custom></p>")).toBe("<p>keepme</p>")
  })

  it("replaces out-of-range and surrogate character references instead of throwing", () => {
    for (const ref of [
      "&#x110000;",
      "&#99999999;",
      "&#xD800;",
      "&#57343;",
      "&#99999999999999999999;",
    ]) {
      expect(sanitizeHtml(`<img alt="a${ref}b">`)).toBe('<img alt="a\ufffdb">')
    }
    expect(sanitizeHtml('<img alt="&#x10FFFF;&#65;">')).toBe('<img alt="\u{10ffff}A">')
  })
})
