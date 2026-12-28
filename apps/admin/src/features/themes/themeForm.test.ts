import { expect, it } from "vitest"
import {
  changedSettings,
  colorFieldErrors,
  invalidSettings,
  mainColorsOf,
  sameSettings,
  withSetting,
} from "./themeForm"

it("ignores key order at every depth but not array order or values", () => {
  const a = { primaryColor: "#000", nav: { items: [1, 2], label: "x" } }
  expect(sameSettings(a, { nav: { label: "x", items: [1, 2] }, primaryColor: "#000" })).toBe(true)
  expect(sameSettings(a, { ...a, nav: { label: "x", items: [2, 1] } })).toBe(false)
  expect(sameSettings({ a: 1 }, null)).toBe(false)
})

it("writes and takes out one setting and keeps the others", () => {
  const start = { primaryColor: "#fff", customKey: "keep-me" }
  expect(withSetting(start, "accentColor", " #abc ")).toEqual({ ...start, accentColor: "#abc" })
  expect(withSetting(start, "primaryColor", "  ")).toEqual({ customKey: "keep-me" })
  expect(changedSettings(start, { customKey: "keep-me", radius: 4 })).toEqual({
    primaryColor: null,
    radius: 4,
  })
})

it("names what the shop would refuse", () => {
  const settings = { primaryColor: "#12", darkRingColor: "red", accentColor: "#abc", radius: 99 }
  expect(Object.keys(colorFieldErrors(settings))).toEqual(["primaryColor", "darkRingColor"])
  expect(invalidSettings(settings)).toEqual(["primaryColor", "darkRingColor", "radius"])
  expect(mainColorsOf(settings)).toEqual([["accent", "#abc"]])
})
