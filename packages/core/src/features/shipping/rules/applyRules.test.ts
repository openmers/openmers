import { describe, expect, it } from "vitest"
import { applyRules, type RuleCart } from "./applyRules"
import { type DeliveryRule, deliveryRuleSchema } from "./schema"

const option = (publicId: string) => ({
  methodId: 1,
  publicId,
  name: publicId,
  amount: 0,
  taxCategoryId: 1,
  pickupLocationId: null,
})
const offered = [option("a"), option("b"), option("c")]

const cart = (over: Partial<RuleCart> = {}): RuleCart => ({
  address: { country: "TR", region: null, postalCode: "34122" },
  subtotal: 5_000,
  collections: new Set(["col_1"]),
  ...over,
})
const rule = (over: Partial<DeliveryRule>): DeliveryRule => ({
  id: "r",
  name: "r",
  enabled: true,
  action: "hide",
  methods: ["b"],
  when: {},
  ...over,
})
const names = (rules: DeliveryRule[], of = cart()) =>
  applyRules(offered, rules, of).map(({ name }) => name)

describe("applyRules", () => {
  it("hides, renames and moves methods, one rule after the other", () => {
    expect(names([rule({})])).toEqual(["a", "c"])
    expect(names([rule({ action: "first", methods: ["c", "b"] })])).toEqual(["b", "c", "a"])
    expect(names([rule({ action: "last", methods: ["a"] })])).toEqual(["b", "c", "a"])
    expect(
      names([rule({ action: "rename", title: "Cold chain" }), rule({ methods: ["a"] })]),
    ).toEqual(["Cold chain", "c"])
    expect(names([rule({ enabled: false }), rule({ methods: ["gone"] })])).toEqual(["a", "b", "c"])
  })

  it("needs every given condition", () => {
    const hidden = (when: DeliveryRule["when"], of?: RuleCart) =>
      names([rule({ when })], of).length < 3
    expect(hidden({ countries: ["TR"], postalCodes: ["341*"] })).toBe(true)
    expect(hidden({ countries: ["TR"], postalCodes: ["06*"] })).toBe(false)
    expect(hidden({ countries: ["DE"] })).toBe(false)
    expect(hidden({ countries: ["TR"] }, cart({ address: null }))).toBe(false)
    expect(hidden({ minOrder: 5_000, maxOrder: 5_000 })).toBe(true)
    expect(hidden({ maxOrder: 4_999 })).toBe(false)
    // an amount means nothing in another currency
    expect(hidden({ minOrder: 0 }, cart({ subtotal: null }))).toBe(false)
    expect(hidden({ collections: ["col_1", "col_2"] })).toBe(true)
    expect(hidden({ collections: ["col_2"] })).toBe(false)
  })

  it("refuses a rename without a name and a range that is upside down", () => {
    const ok = (over: Partial<DeliveryRule>) => deliveryRuleSchema.safeParse(rule(over)).success
    expect(ok({})).toBe(true)
    expect(ok({ action: "rename" })).toBe(false)
    expect(ok({ when: { minOrder: 2, maxOrder: 1 } })).toBe(false)
  })
})
