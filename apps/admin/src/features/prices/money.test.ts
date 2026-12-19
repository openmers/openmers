import { describe, expect, it } from "vitest"
import { currencyFractionDigits, currencySymbol, toMajorUnits, toMinorUnits } from "./money"

describe("currency helpers", () => {
  it("uses the currency's minor-unit digits: JPY 0, USD 2, KWD 3", () => {
    expect(currencyFractionDigits("JPY")).toBe(0)
    expect(currencyFractionDigits("USD")).toBe(2)
    expect(currencyFractionDigits("KWD")).toBe(3)
  })

  it("falls back to 2 digits and the code for an unknown currency", () => {
    expect(currencyFractionDigits("XYZ")).toBe(2)
    expect(currencySymbol("XYZ")).toBe("XYZ")
  })

  it("renders the en-US symbol for known currencies", () => {
    expect(currencySymbol("USD")).toBe("$")
    expect(currencySymbol("JPY")).toBe("¥")
    expect(currencySymbol("KWD")).toBe("KWD")
  })

  it("converts integer minor units to major-unit text", () => {
    expect(toMajorUnits(1234, "USD")).toBe("12.34")
    expect(toMajorUnits(123, "JPY")).toBe("123")
    expect(toMajorUnits(1234, "KWD")).toBe("1.234")
  })

  it("converts major-unit text to integer minor units", () => {
    expect(toMinorUnits("12.34", "USD")).toBe(1234)
    expect(toMinorUnits("123", "JPY")).toBe(123)
    expect(toMinorUnits("1.234", "KWD")).toBe(1234)
    expect(toMinorUnits("12.34", "XYZ")).toBe(1234)
    expect(toMinorUnits("1,50", "USD")).toBe(150)
  })

  it("returns null for empty or malformed amounts", () => {
    expect(toMinorUnits("", "USD")).toBeNull()
    expect(toMinorUnits("abc", "USD")).toBeNull()
    expect(toMinorUnits("12.3.4", "USD")).toBeNull()
    expect(toMinorUnits("-1", "USD")).toBeNull()
    expect(toMinorUnits("1e3", "USD")).toBeNull()
  })
})
