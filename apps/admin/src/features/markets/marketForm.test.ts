import { describe, expect, it } from "vitest"
import { MARKET_LANG_MAX_LENGTH, MARKET_NAME_MAX_LENGTH, validateMarket } from "./marketForm"

describe("validateMarket", () => {
  it("accepts a valid market", () => {
    expect(
      validateMarket({
        name: "Germany",
        currency: "EUR",
        lang: "de",
        enabled: true,
        position: "2",
      }),
    ).toEqual({})
  })

  it("enforces contract limits as field errors", () => {
    expect(
      validateMarket({
        name: "x".repeat(MARKET_NAME_MAX_LENGTH + 1),
        currency: "EUR",
        lang: "a".repeat(MARKET_LANG_MAX_LENGTH + 1),
        enabled: true,
        position: "10000",
      }),
    ).toEqual({
      name: "Name is too long",
      lang: "Language code is too long",
      position: "Use a whole number between 0 and 9999",
    })
  })

  it("accepts values at the limits", () => {
    expect(
      validateMarket({
        name: "x".repeat(MARKET_NAME_MAX_LENGTH),
        currency: "EUR",
        lang: "a".repeat(MARKET_LANG_MAX_LENGTH),
        enabled: true,
        position: "9999",
      }),
    ).toEqual({})
  })
})
