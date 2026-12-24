import { describe, expect, it } from "vitest"
import { m } from "../paraglide/messages.js"
import { directionOf, inEveryLanguage, localeOf } from "./locale"

describe("localeOf", () => {
  it("reads the language of a tag and falls back to English", () => {
    expect(["tr", "TR-tr", "ar-EG", "de", "", null].map(localeOf)).toEqual([
      "tr",
      "tr",
      "ar",
      "en",
      "en",
      "en",
    ])
  })
})

it("writes each language in its own words", () => {
  const texts = inEveryLanguage((t) => m.sms_order_placed({ number: "7" }, t))
  expect(new Set(Object.values(texts)).size).toBe(Object.keys(texts).length)
  expect(texts.ar).toContain("7")
  expect(directionOf("ar")).toBe("rtl")
})
