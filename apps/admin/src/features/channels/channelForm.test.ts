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
    })
    expect(input.statementName).toBe("ACME")
    expect(input.defaultCurrency).toBe("USD")
    expect(input.currencies).toEqual(["USD", "EUR"])
  })
})

describe("validate", () => {
  const base = toUpdateInput(channel, toValues(channel))

  it("accepts a valid input", () => {
    expect(validate(base)).toEqual({})
  })

  it("requires the default currency to be in the list", () => {
    expect(validate({ ...base, defaultCurrency: "EUR" })).toEqual({
      defaultCurrency: "Must be one of the currencies.",
    })
  })

  it("reports schema errors per field and skips the list rule for an invalid default", () => {
    const errors = validate({ ...base, currencies: [], timezone: "" })
    expect(errors.currencies).toBe("This value is invalid.")
    expect(errors.timezone).toBe("This value is invalid.")
    expect(errors.defaultCurrency).toBe("Must be one of the currencies.")
  })
})
