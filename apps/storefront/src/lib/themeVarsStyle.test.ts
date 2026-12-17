import { describe, expect, it } from "vitest"
import { themeVarsStyle } from "./themeVarsStyle"

describe("themeVarsStyle", () => {
  it("joins valid custom properties", () => {
    expect(themeVarsStyle({ "--primary": "#111111", "--accent": "#abc" })).toBe(
      "--primary: #111111; --accent: #abc",
    )
  })

  it("returns undefined when empty or missing", () => {
    expect(themeVarsStyle(undefined)).toBeUndefined()
    expect(themeVarsStyle({})).toBeUndefined()
  })

  it("drops keys without -- and non-hex values", () => {
    expect(
      themeVarsStyle({
        primary: "#fff",
        "--bad key": "#fff",
        "--accent": "red",
        "--background": "#fff;}body{",
        "--foreground": "#000",
      }),
    ).toBe("--foreground: #000")
  })
})
