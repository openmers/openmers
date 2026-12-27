import { describe, expect, it } from "vitest"
import { chooseRule, kindErrors, kindOf, startActions, withMinimum } from "./promotionKinds"
import { emptyPromotion, type PromotionFormValues } from "./promotionsForm"
import { ACTION_DEFS, CONDITION_DEFS, type RuleInput, ruleToForm } from "./promotionsRules"
import { MINIMUM } from "./ruleGroups"

const stored = (actions: RuleInput[], conditions: RuleInput[] = []): PromotionFormValues => ({
  ...emptyPromotion,
  actions: actions.map((rule) => ruleToForm(rule.code, rule.args, ACTION_DEFS)),
  conditions: conditions.map((rule) => ruleToForm(rule.code, rule.args, CONDITION_DEFS)),
})
const off = { code: "linePercent", args: { bp: 1000 } }
const mug = { code: "linePercent", args: { bp: 1000, productIds: ["prd_1"] } }
const free = { code: "shippingPercent", args: { bp: 10_000 } }
const bxgy = {
  code: "buyXGetY",
  args: {
    buyQuantity: 2,
    buyProductIds: ["prd_1"],
    getQuantity: 1,
    getProductIds: ["prd_2"],
    bp: 1,
  },
}
const minimum = { code: "minAmount", args: { amount: 1 } }
const toTurkey = { code: "shipsTo", args: { countries: ["TR"] } }

describe("kindOf", () => {
  it("finds the form of the stored rules", () => {
    expect(kindOf(stored([off]))).toBe("order")
    expect(kindOf(stored([mug], [minimum]))).toBe("products")
    expect(kindOf(stored([free], [toTurkey]))).toBe("shipping")
    expect(kindOf(stored([bxgy], [{ code: "firstOrder", args: {} }]))).toBe("buyXGetY")
  })

  it("leaves what a form would hide to the custom editor", () => {
    expect(kindOf(stored([]))).toBe("custom")
    expect(kindOf(stored([off, free]))).toBe("custom")
    expect(kindOf(stored([off], [toTurkey]))).toBe("order")
    expect(kindOf(stored([off], [toTurkey, { code: "firstOrder", args: {} }]))).toBe("custom")
    expect(kindOf(stored([bxgy], [minimum]))).toBe("custom")
    expect(kindOf(stored([off], [minimum, minimum]))).toBe("custom")
    const contains = { code: "containsProducts", args: { productIds: ["prd_1"], minQuantity: 2 } }
    expect(kindOf(stored([off], [contains]))).toBe("custom")
    expect(kindOf(stored([off], [{ code: "personalized", args: { required: true } }]))).toBe(
      "custom",
    )
  })
})

it("lets a minimum count the products of the discount, or the whole cart", () => {
  const values = stored([mug], [minimum])
  const own = withMinimum("products", values)
  expect(own.conditions[0]?.args).toMatchObject({ amount: "1", productIds: "prd_1" })
  expect(kindOf(own)).toBe("products")
  const cart = withMinimum("products", { ...own, minimumOf: "cart" })
  expect(cart.conditions[0]?.args.productIds).toBe("")
  expect(kindOf({ ...own, actions: stored([bxgy]).actions })).toBe("custom")
})

it("swaps, adds and takes out the one rule of a choice", () => {
  const { conditions } = stored([off], [minimum, toTurkey])
  const codes = (code: string | null) => chooseRule(conditions, MINIMUM, code).map((r) => r.code)
  expect(codes("containsProducts")).toEqual(["containsProducts", "shipsTo"])
  expect(codes(null)).toEqual(["shipsTo"])
  expect(chooseRule([], MINIMUM, "minAmount")).toHaveLength(1)
})

it("asks for what the kind cannot do without", () => {
  const start = (kind: "products" | "buyXGetY" | "shipping") =>
    kindErrors(kind, { ...emptyPromotion, actions: startActions(kind) })
  expect(start("products").actions).toMatch("what the customer saves")
  expect(kindErrors("products", stored([off])).actions).toMatch("at least one product")
  expect(start("buyXGetY").actions).toMatch("has to buy")
  expect(start("shipping")).toEqual({})
  expect(kindErrors("buyXGetY", stored([bxgy]))).toEqual({})
  const anyItems = stored([off], [{ code: "containsProducts", args: {} }])
  expect(kindErrors("order", anyItems).conditions).toMatch("minimum quantity")
})
