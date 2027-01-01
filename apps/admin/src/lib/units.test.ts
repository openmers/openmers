import { expect, it } from "vitest"
import { fromUnit, MEASURES, toUnit } from "./units"

it("shows stored grams and millimetres in the chosen unit, and reads them back", () => {
  const { weight, side } = MEASURES
  expect(toUnit("1250", weight.kg)).toBe("1.25")
  expect(fromUnit("1,25", weight.kg)).toBe("1250")
  expect(toUnit("305", side.cm)).toBe("30.5")
  expect(fromUnit("10", side.in)).toBe("254")
  expect(toUnit("254", side.in)).toBe("10")
  // a whole pound comes back as a whole pound, though grams are rounded
  expect(toUnit(fromUnit("1", weight.lb), weight.lb)).toBe("1")
  expect(toUnit("", side.cm)).toBe("")
  expect(fromUnit(".", side.cm)).toBe("")
})
