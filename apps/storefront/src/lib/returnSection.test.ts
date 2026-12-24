import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const file = readFileSync(
  new URL("../themes/default/components/ReturnSection.astro", import.meta.url),
  "utf8",
)

describe("ReturnSection", () => {
  it("shows the empty state when returns are allowed but no line is returnable", () => {
    expect(file).toContain("m.nothing_left_to_return()")
    expect(file).toContain("returnSettings.canRequest && formLines.length === 0")
  })
})
