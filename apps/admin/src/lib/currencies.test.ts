import { COUNTRY_CODES } from "@openmers/contract/countries"
import { expect, it } from "vitest"
import { CURRENCIES, currencyLabel, currencyOf, currencySign } from "./currencies"

it("knows the currency of every country and the runtime can format each one", () => {
  expect(currencyOf("TR")).toBe("TRY")
  expect(currencyOf("DE")).toBe("EUR")
  expect(COUNTRY_CODES.filter((code) => currencyOf(code) === "USD")).toHaveLength(18)
  for (const currency of CURRENCIES) {
    expect(() => new Intl.NumberFormat("en", { style: "currency", currency })).not.toThrow()
  }
})

it("names a currency and gives its sign when it has one", () => {
  expect(currencyLabel("TRY")).toBe("Turkish Lira (TRY)")
  expect(currencySign("TRY")).toBe("₺")
  expect(currencySign("CAD")).toBe("$")
  expect(currencySign("CHF")).toBe("")
  expect(currencyLabel("QQQ")).toBe("QQQ")
})
