import { describe, expect, it } from "vitest"
import { themeSettingsToCssVars } from "./themeSettingsToCssVars"

describe("themeSettingsToCssVars", () => {
  it("maps allow-listed hex colors to existing token variables", () => {
    expect(
      themeSettingsToCssVars({
        primaryColor: "#111111",
        accentColor: "#AbC",
        backgroundColor: "#ffffff",
        foregroundColor: "#000",
      }),
    ).toEqual({
      "--primary": "#111111",
      "--accent": "#AbC",
      "--background": "#ffffff",
      "--foreground": "#000",
    })
  })

  it("drops non-hex values, injection attempts, non-strings and unknown keys", () => {
    expect(
      themeSettingsToCssVars({
        primaryColor: "red",
        accentColor: "url(x)",
        backgroundColor: "#fff;}body{",
        foregroundColor: 123,
        unknownColor: "#fff",
        primary: "#fff",
      }),
    ).toEqual({})
  })

  it("returns an empty object for non-object input", () => {
    expect(themeSettingsToCssVars(null)).toEqual({})
    expect(themeSettingsToCssVars(["#fff"])).toEqual({})
    expect(themeSettingsToCssVars("primaryColor")).toEqual({})
  })
})
