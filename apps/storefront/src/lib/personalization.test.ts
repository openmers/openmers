import { describe, expect, it } from "vitest"
import { personalizationFromFormData, toPersonalization } from "./personalization"

const definition = {
  enabled: true,
  fields: [
    { key: "engraving", type: "text", label: { en: "Engraving", tr: "Kazıma" }, required: true },
    { key: "color", type: "select", options: ["red", "blue"] },
    { key: "gift", type: "boolean", label: "Gift wrap" },
    { key: "photo", type: "image" },
  ],
}

describe("toPersonalization", () => {
  it("resolves labels and text defaults for the requested language", () => {
    const model = toPersonalization(definition, "tr", "USD")
    expect(model?.fields).toEqual([
      {
        key: "engraving",
        type: "text",
        label: "Kazıma",
        required: true,
        maxLength: 250,
        pattern: null,
        multiline: false,
      },
      { key: "color", type: "select", label: "color", required: false, options: ["red", "blue"] },
      { key: "gift", type: "boolean", label: "Gift wrap", required: false },
      { key: "photo", type: "image", label: "photo", required: false },
    ])
  })

  it("asks a number or a date with the browser's own field", () => {
    const fields = [
      { key: "count", type: "integer", min: 1 },
      { key: "day", type: "date" },
      { key: "ink", type: "color" },
      { key: "ink2", type: "color", required: true },
    ]
    expect(toPersonalization({ enabled: true, fields }, "en", "USD")?.fields).toMatchObject([
      { type: "typed", input: { type: "number", min: 1, step: 1 } },
      { type: "typed", input: { type: "date" } },
      // an optional one has to be able to stay empty
      { type: "typed", input: { type: "text" } },
      { type: "typed", input: { type: "color" } },
    ])
  })

  it("returns null for a disabled, missing or malformed definition", () => {
    expect(toPersonalization({ enabled: false }, "en", "USD")).toBeNull()
    expect(toPersonalization(null, "en", "USD")).toBeNull()
    expect(toPersonalization({ enabled: true, fields: [] }, "en", "USD")).toBeNull()
    expect(toPersonalization({ enabled: true }, "en", "USD")).toBeNull()
  })
})

describe("personalizationFromFormData", () => {
  function form(entries: [string, string][]): FormData {
    const data = new FormData()
    for (const [key, value] of entries) data.set(key, value)
    return data
  }

  it("rebuilds typed values and drops empty fields", () => {
    const value = personalizationFromFormData(
      form([
        ["personalization[text][engraving]", "  Ada  "],
        ["personalization[select][color]", "red"],
        ["personalization[boolean][gift]", "on"],
        ["personalization[text][blank]", ""],
        ["quantity", "2"],
      ]),
    )
    expect(value).toEqual({ engraving: "Ada", color: "red", gift: true })
  })

  it("is undefined when the form has no personalization fields", () => {
    expect(personalizationFromFormData(form([["quantity", "1"]]))).toBeUndefined()
    expect(personalizationFromFormData(form([["personalization[text][x]", "   "]]))).toBeUndefined()
  })

  it("says what a field adds to the price in the shown currency", () => {
    const raw = {
      enabled: true,
      fields: [
        { key: "gift", type: "boolean" },
        { key: "text", type: "text" },
        { key: "size", type: "select", options: ["S"] },
      ],
      surcharge: [
        { when: "gift", amount: { USD: 500, EUR: 450 } },
        { when: "text", percent: 10 },
        { when: "size", amount: 100, currency: "EUR" },
      ],
    }
    const extras = toPersonalization(raw, "en", "USD")?.fields.map((field) => field.extraText)
    expect(extras).toEqual(["+$5.00", "+10%", undefined])
  })
})
