import { COUNTRY_CODES } from "@openmers/contract/countries"
import { expect, it } from "vitest"
import { CURRENCIES, currencyOf } from "./currencies"

it("knows the currency of every country and the runtime can format each one", () => {
  expect(currencyOf("TR")).toBe("TRY")
  expect(currencyOf("DE")).toBe("EUR")
  expect(COUNTRY_CODES.filter((code) => currencyOf(code) === "USD")).toHaveLength(18)
  for (const currency of CURRENCIES) {
    expect(() => new Intl.NumberFormat("en", { style: "currency", currency })).not.toThrow()
  }
})
