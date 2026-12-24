import { describe, expect, it } from "vitest"
import { tokens } from "./index"

const { light, dark } = tokens.colors

describe("tokens", () => {
  it("has the same colors in light and dark", () => {
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort())
  })

  // The e-mail layout writes these straight into inline styles, and mail clients only read hex.
  it("writes colors in hex", () => {
    for (const color of [...Object.values(light), ...Object.values(dark)]) {
      expect(color).toMatch(/^#([0-9a-f]{6}|[0-9a-f]{8})$/)
    }
  })

  it("only overrides existing variables in dark", () => {
    for (const name of Object.keys(tokens.rootDark)) expect(tokens.root).toHaveProperty(name)
  })
})
