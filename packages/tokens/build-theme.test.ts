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

  it("gives the docs site the same values", () => {
    const docs = readFileSync(new URL("../../apps/docs/theme.css", import.meta.url), "utf8")
    // The formatter breaks long values over several lines.
    const bare = (text: string) => text.replace(/\s+/g, "")
    const [light = "", dark = ""] = docs.split(':root[data-theme="dark"] {')
    for (const [text, values] of [
      [light, { ...tokens.colors.light, ...tokens.root }],
      [dark, { ...tokens.colors.dark, ...tokens.rootDark }],
    ] as const) {
      for (const [name, value] of Object.entries(values)) {
        expect(bare(text)).toContain(bare(`--${name}: ${value};`))
      }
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
