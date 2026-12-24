import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { tokens } from "./src/index"

const css = readFileSync(new URL("../ui/src/theme.css", import.meta.url), "utf8")
const block = (selector: string) => css.split(`${selector} {`)[1]?.split("\n}")[0] ?? ""

describe("theme.css", () => {
  it.each([
    [":root", tokens.colors.light],
    ['[data-mode="dark"]', tokens.colors.dark],
    [":root", tokens.root],
    ['[data-mode="dark"]', tokens.rootDark],
  ])("writes every value into %s", (selector, values) => {
    const written = block(selector)
    for (const [name, value] of Object.entries(values)) {
      expect(written).toContain(`--${name}: ${value};`)
    }
  })

  it("maps every color to a Tailwind theme variable", () => {
    for (const name of Object.keys(tokens.colors.light)) {
      expect(css).toContain(`--color-${name}: var(--${name});`)
    }
  })

  it("is marked as generated", () => {
    expect(css.startsWith("/* GENERATED")).toBe(true)
  })
})
