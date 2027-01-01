import { expect, it } from "vitest"
import { canCondition, canFilter, fitsCategory } from "./fieldUses"

it("covers a category and everything below it, by type or Google category", () => {
  expect(fitsCategory(undefined, {})).toBe(true)
  expect(fitsCategory(["Shirts"], {})).toBe(false)
  expect(fitsCategory(["shirts "], { productType: "Shirts" })).toBe(true)
  const shirt = { productType: null, googleCategory: "Apparel > Clothing > Shirts" }
  expect(fitsCategory(["Apparel > Clothing"], shirt)).toBe(true)
  expect(fitsCategory(["Apparel > Cloth"], shirt)).toBe(false)
})

it("filters by lists and records, but collects by one plain value only", () => {
  const field = { entity: "product", type: "text" as const, list: false, rules: {} }
  expect(canCondition(field)).toBe(true)
  expect(canCondition({ ...field, list: true })).toBe(false)
  expect(canFilter({ ...field, list: true })).toBe(true)
  expect(canFilter({ ...field, type: "json" })).toBe(false)
  expect(canFilter({ ...field, type: "reference", rules: { to: "mixed" } })).toBe(false)
  expect(canFilter({ ...field, entity: "customer" })).toBe(false)
})
