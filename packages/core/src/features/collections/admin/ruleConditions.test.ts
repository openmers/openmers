import { expect, it } from "vitest"
import { conditionHolds, type RuleCondition, type RuleFacts } from "./ruleConditions"

const facts: RuleFacts = {
  name: ["Blue Mug", "Mavi Kupa"],
  vendor: "Acme",
  type: null,
  tags: ["New", "gift"],
  sku: "MUG-1",
  price: 1500,
}
const holds = (field: RuleCondition["field"], op: RuleCondition["op"], value: string, over = {}) =>
  conditionHolds({ field, op, value }, { ...facts, ...over })

it("compares text in any language and letter case", () => {
  expect(holds("name", "contains", "kupa")).toBe(true)
  expect(holds("name", "starts_with", "blue")).toBe(true)
  expect(holds("vendor", "is", " ACME ")).toBe(true)
  expect(holds("sku", "starts_with", "cup")).toBe(false)
})

it("takes a not as none of them, and an empty field as nothing", () => {
  expect(holds("tag", "is", "new")).toBe(true)
  expect(holds("tag", "is_not", "new")).toBe(false)
  expect(holds("tag", "not_contains", "sale")).toBe(true)
  expect(holds("type", "is", "mug")).toBe(false)
  expect(holds("type", "is_not", "mug")).toBe(true)
})

it("compares prices; one without a price never fits", () => {
  expect(holds("price", "less_than", "1500")).toBe(false)
  expect(holds("price", "more_than", "1499")).toBe(true)
  expect(holds("price", "less_than", "9999", { price: null })).toBe(false)
})
