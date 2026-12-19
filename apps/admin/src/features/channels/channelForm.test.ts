import { describe, expect, it } from "vitest"
import { type ChannelDetail, toUpdateInput, toValues, validate } from "./channelForm"

const channel = {
  id: "chn_main",
  version: 3,
  statementName: null,
  syncPrices: false,
  defaultCurrency: "TRY",
  currencies: ["TRY", "USD"],
  defaultLang: "tr",
  langs: ["tr", "en"],
  timezone: "Europe/Istanbul",
} as unknown as ChannelDetail

describe("toValues / toUpdateInput", () => {
  it("joins lists for editing and round-trips to the same input", () => {
    const values = toValues(channel)
    expect(values.currencies).toBe("TRY, USD")
    expect(values.langs).toBe("tr, en")
    expect(values.statementName).toBe("")
    expect(toUpdateInput(channel, values)).toEqual({
      id: "chn_main",
      version: 3,
      statementName: null,
      syncPrices: false,
      defaultCurrency: "TRY",
      currencies: ["TRY", "USD"],
      defaultLang: "tr",
      langs: ["tr", "en"],
      timezone: "Europe/Istanbul",
    })
  })

  it("trims, drops empty list items and normalizes case", () => {
    const input = toUpdateInput(channel, {
      ...toValues(channel),
      statementName: "  ACME  ",
      defaultCurrency: " usd ",
      currencies: " usd, ,eur,",
      defaultLang: " EN ",
      langs: "EN, ,De-AT ,",
    })
    expect(input.statementName).toBe("ACME")
    expect(input.defaultCurrency).toBe("USD")
    expect(input.currencies).toEqual(["USD", "EUR"])
    expect(input.defaultLang).toBe("en")
    // Current behaviour: language tags are lowercased, so region casing is not kept.
    expect(input.langs).toEqual(["en", "de-at"])
  })
})

describe("validate", () => {
  const base = toUpdateInput(channel, toValues(channel))

  it("accepts a valid input", () => {
    expect(validate(base)).toEqual({})
  })

  it("requires the defaults to be in their lists", () => {
    expect(validate({ ...base, defaultCurrency: "EUR", defaultLang: "de" })).toEqual({
      defaultCurrency: "Must be one of the currencies.",
      defaultLang: "Must be one of the languages.",
    })
  })

  it("reports schema errors per field and skips the list rule for an invalid default", () => {
    const errors = validate({ ...base, currencies: [], langs: [], timezone: "", defaultLang: "x" })
    expect(errors.currencies).toBe("This value is invalid.")
    expect(errors.langs).toBe("This value is invalid.")
    expect(errors.timezone).toBe("This value is invalid.")
    expect(errors.defaultLang).toBe("This value is invalid.")
    expect(errors.defaultCurrency).toBe("Must be one of the currencies.")
  })
})
