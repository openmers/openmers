import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const file = readFileSync(
  new URL("../themes/default/templates/quickOrder.astro", import.meta.url),
  "utf8",
)

describe("quick order markup", () => {
  it("marks every table header as a column header", () => {
    const headers = file.match(/<th\b[^>]*>/g) ?? []
    expect(headers).toHaveLength(3)
    for (const header of headers) expect(header).toContain('scope="col"')
  })

  it("announces the line errors list as an alert", () => {
    expect(file).toMatch(/<ul role="alert"[^>]*>/)
  })
})
