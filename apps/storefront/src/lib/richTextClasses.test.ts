import { describe, expect, it } from "vitest"
import { RICH_TEXT_CLASS } from "./richTextClasses"

describe("RICH_TEXT_CLASS", () => {
  it("covers the supported rich-text elements", () => {
    for (const tag of [
      "p",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "ul",
      "ol",
      "li",
      "a",
      "blockquote",
      "img",
      "table",
      "td",
      "th",
      "hr",
      "pre",
      "code",
    ]) {
      expect(RICH_TEXT_CLASS).toContain(`[&_${tag}]:`)
    }
    expect(RICH_TEXT_CLASS).toContain("[&_img]:max-w-full")
    expect(RICH_TEXT_CLASS).toContain("[&_img]:rounded-lg")
    expect(RICH_TEXT_CLASS).toContain("[&_table]:overflow-x-auto")
  })
})
