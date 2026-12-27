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
  it("round-trips to the same input", () => {
    const values = toValues(channel)
    expect(values.currencies).toEqual(["TRY", "USD"])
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

  it("trims the name", () => {
    const input = toUpdateInput(channel, { ...toValues(channel), statementName: "  ACME  " })
    expect(input.statementName).toBe("ACME")
  })
})

describe("validate", () => {
  const base = toUpdateInput(channel, toValues(channel))

  it("accepts a valid input", () => {
    expect(validate(base)).toEqual({})
  })

  it("reports schema errors per field", () => {
    const errors = validate({ ...base, currencies: [], timezone: "" })
    expect(errors).toEqual({
      currencies: "This value is invalid.",
      timezone: "This value is invalid.",
    })
  })
})
