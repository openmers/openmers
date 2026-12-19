import { describe, expect, it } from "vitest"
import {
  applyColorField,
  colorFieldErrors,
  isValidHexColor,
  parseSettings,
  readColorFields,
  sameSettings,
} from "./themeForm"

describe("sameSettings", () => {
  it("ignores key order at every depth but not array order or values", () => {
    const a = { primaryColor: "#000", nav: { items: [1, 2], label: "x" } }
    expect(sameSettings(a, { nav: { label: "x", items: [1, 2] }, primaryColor: "#000" })).toBe(true)
    expect(sameSettings(a, { ...a, nav: { label: "x", items: [2, 1] } })).toBe(false)
    expect(sameSettings(a, { ...a, primaryColor: "#111" })).toBe(false)
    expect(sameSettings({ a: 1 }, { a: 1, b: 2 })).toBe(false)
    expect(sameSettings({ a: 1 }, null)).toBe(false)
  })
})

describe("theme color form mapping", () => {
  it("reads the four known color keys and ignores unknown keys", () => {
    const settings = {
      primaryColor: "#fff",
      accentColor: "#112233",
      backgroundColor: 12,
      customKey: "keep-me",
    }
    expect(readColorFields(settings)).toEqual({
      primaryColor: "#fff",
      accentColor: "#112233",
      backgroundColor: "",
      foregroundColor: "",
    })
  })

  it("updates the settings JSON and preserves unknown keys", () => {
    const original = { customKey: { nested: true }, primaryColor: "#000000" }
    const updated = applyColorField(original, "accentColor", " #abc ")
    expect(updated).toEqual({
      customKey: { nested: true },
      primaryColor: "#000000",
      accentColor: "#abc",
    })
    expect(original).toEqual({ customKey: { nested: true }, primaryColor: "#000000" })
    expect(applyColorField(updated, "primaryColor", "  ")).toEqual({
      customKey: { nested: true },
      accentColor: "#abc",
    })
  })

  it("validates #RGB and #RRGGBB hex values", () => {
    expect(isValidHexColor("#abc")).toBe(true)
    expect(isValidHexColor("#AABBCC")).toBe(true)
    expect(isValidHexColor("#abcd")).toBe(false)
    expect(isValidHexColor("red")).toBe(false)
    expect(isValidHexColor("#abc\n")).toBe(false)
  })

  it("reports errors for invalid present color keys only", () => {
    expect(colorFieldErrors({})).toEqual({})
    expect(colorFieldErrors({ primaryColor: "#123", customKey: "anything" })).toEqual({})
    expect(
      colorFieldErrors({
        primaryColor: "red",
        accentColor: "#12",
        backgroundColor: 12,
        foregroundColor: "",
      }),
    ).toEqual({
      primaryColor: "Use a hex color such as #RGB or #RRGGBB.",
      accentColor: "Use a hex color such as #RGB or #RRGGBB.",
      backgroundColor: "Use a hex color such as #RGB or #RRGGBB.",
      foregroundColor: "Use a hex color such as #RGB or #RRGGBB.",
    })
  })

  it("keeps the color form and JSON text in sync for valid and invalid input", () => {
    const parsed = parseSettings(JSON.stringify({ unknownKey: 1, primaryColor: "#fff" }))
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    const next = applyColorField(parsed.value, "primaryColor", "#12")
    const reparsed = parseSettings(JSON.stringify(next, null, 2))
    expect(reparsed.ok).toBe(true)
    if (!reparsed.ok) return
    expect(readColorFields(reparsed.value).primaryColor).toBe("#12")
    expect(reparsed.value.unknownKey).toBe(1)
    expect(colorFieldErrors(reparsed.value)).toEqual({
      primaryColor: "Use a hex color such as #RGB or #RRGGBB.",
    })
  })
})
