import { describe, expect, it } from "vitest"
import { htmlToText } from "./htmlText"

describe("htmlToText", () => {
  it("strips tags and collapses whitespace", () => {
    expect(htmlToText("<p>Hello <strong>world</strong></p><p>Again</p>")).toBe("Hello world Again")
  })

  it("drops script and style content entirely", () => {
    expect(htmlToText("<p>Hi</p><script>alert(1)</script><style>p{}</style>")).toBe("Hi")
  })

  it("decodes entities and keeps plain text", () => {
    expect(htmlToText("A &amp; B &lt; C &#39;d&#39;")).toBe("A & B < C 'd'")
    expect(htmlToText("  Plain text  ")).toBe("Plain text")
  })

  it("replaces out-of-range and surrogate code points instead of throwing", () => {
    expect(htmlToText("a&#x110000;b&#99999999999;c&#xD800;d&#57343;")).toBe(
      "a\ufffdb\ufffdc\ufffdd\ufffd",
    )
    expect(htmlToText(`&#${"9".repeat(400)};`)).toBe("\ufffd")
    expect(htmlToText("&#x10FFFF;&#65;&#x41;")).toBe("\u{10ffff}AA")
  })
})
