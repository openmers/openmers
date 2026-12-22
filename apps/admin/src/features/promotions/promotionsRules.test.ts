import { describe, expect, it } from "vitest"
import {
  ACTION_DEFS,
  CONDITION_DEFS,
  emptyRule,
  findDef,
  parseRule,
  parseRules,
  ruleToForm,
} from "./promotionsRules"

const linePercent = findDef(ACTION_DEFS, "linePercent")
const minAmount = findDef(CONDITION_DEFS, "minAmount")
const customerGroup = findDef(CONDITION_DEFS, "customerGroup")
const containsProducts = findDef(CONDITION_DEFS, "containsProducts")
const personalized = findDef(CONDITION_DEFS, "personalized")
if (!linePercent || !minAmount || !customerGroup || !containsProducts || !personalized) {
  throw new Error("rule definitions missing")
}

function form(code: string, args: Record<string, string | boolean>) {
  return { id: "rule-1", code, args }
}

describe("parseRule int ranges", () => {
  it("accepts an in-range int and rejects outside, fractional and non-numeric values", () => {
    expect(parseRule(form("linePercent", { bp: "1" }), linePercent).rule).toEqual({
      code: "linePercent",
      args: { bp: 1 },
    })
    expect(parseRule(form("linePercent", { bp: "10000" }), linePercent).rule).toEqual({
      code: "linePercent",
      args: { bp: 10000 },
    })
    expect(parseRule(form("linePercent", { bp: "0" }), linePercent).error).toBe(
      "Percent off products: Percent must be more than 0 and at most 100, with up to two decimals.",
    )
    expect(parseRule(form("linePercent", { bp: "10001" }), linePercent).error).toBe(
      "Percent off products: Percent must be more than 0 and at most 100, with up to two decimals.",
    )
    expect(parseRule(form("linePercent", { bp: "1.5" }), linePercent).error).toContain(
      "must be more than 0 and at most 100",
    )
    expect(parseRule(form("linePercent", { bp: "abc" }), linePercent).error).toContain(
      "must be more than 0 and at most 100",
    )
    expect(parseRule(form("minAmount", { amount: "0" }), minAmount).rule).toEqual({
      code: "minAmount",
      args: { amount: 0 },
    })
    expect(parseRule(form("minAmount", { amount: "-1" }), minAmount).error).toBe(
      "Minimum amount: Amount must be a valid amount.",
    )
  })
})

describe("parseRule records", () => {
  it("keeps public ids and the number of a deleted record, and skips blank parts", () => {
    expect(
      parseRule(form("customerGroup", { groupIds: "grp_a, 2,, grp_c " }), customerGroup).rule,
    ).toEqual({
      code: "customerGroup",
      args: { groupIds: ["grp_a", 2, "grp_c"] },
    })
  })

  it("rejects an empty list (only commas/spaces)", () => {
    expect(parseRule(form("customerGroup", { groupIds: " , , " }), customerGroup).error).toBe(
      "Customer group: Customer groups is required.",
    )
    expect(parseRule(form("customerGroup", { groupIds: "" }), customerGroup).error).toBe(
      "Customer group: Customer groups is required.",
    )
  })
})

describe("parseRule optional fields", () => {
  it("leaves an optional field out when empty and includes it when set", () => {
    expect(
      parseRule(
        form("containsProducts", { productIds: "", variantIds: "", collectionIds: "" }),
        containsProducts,
      ).rule,
    ).toEqual({ code: "containsProducts", args: {} })
    expect(
      parseRule(
        form("containsProducts", {
          productIds: "prod_4, prod_5",
          variantIds: "",
          collectionIds: "col_7",
          minQuantity: "2",
        }),
        containsProducts,
      ).rule,
    ).toEqual({
      code: "containsProducts",
      args: { productIds: ["prod_4", "prod_5"], collectionIds: ["col_7"], minQuantity: 2 },
    })
    expect(
      parseRule(
        form("containsProducts", {
          productIds: "",
          variantIds: "",
          collectionIds: "",
          minQuantity: "0",
        }),
        containsProducts,
      ).error,
    ).toBe("Contains products: Minimum quantity must be at least 1.")
  })

  it("requires a non-optional field", () => {
    expect(parseRule(form("linePercent", { bp: "" }), linePercent).error).toBe(
      "Percent off products: Percent is required.",
    )
    expect(parseRule(form("minAmount", { amount: "" }), minAmount).error).toBe(
      "Minimum amount: Amount is required.",
    )
  })

  it("keeps a boolean at its default unless explicitly set", () => {
    const empty = emptyRule(personalized)
    expect(empty.args.required).toBe(true)
    expect(parseRule(form("personalized", {}), personalized).rule).toEqual({
      code: "personalized",
      args: { required: true },
    })
    expect(parseRule(form("personalized", { required: false }), personalized).rule).toEqual({
      code: "personalized",
      args: { required: false },
    })
  })
})

describe("parseRules unknown rule codes", () => {
  it("reports an unknown operation by its 1-based index and leaves it out", () => {
    const result = parseRules(
      [
        form("minAmount", { amount: "10" }),
        form("couponCode", {}),
        form("linePercent", { bp: "5" }),
      ],
      [...CONDITION_DEFS, ...ACTION_DEFS],
    )
    expect(result.rules).toEqual([
      { code: "minAmount", args: { amount: 10 } },
      { code: "linePercent", args: { bp: 5 } },
    ])
    expect(result.errors).toEqual(["Rule 2 uses an unknown operation."])
  })
})

describe("ruleToForm", () => {
  it("maps stored args to editable values and ignores unknown keys", () => {
    expect(
      ruleToForm("customerGroup", { groupIds: [2, 4], extra: "ignored" }, CONDITION_DEFS).args,
    ).toEqual({ groupIds: "2, 4" })
    expect(ruleToForm("linePercent", { bp: 250 }, ACTION_DEFS).args).toEqual({
      productIds: "",
      variantIds: "",
      collectionIds: "",
      bp: "250",
    })
    expect(ruleToForm("unknownCode", { anything: 1 }, ACTION_DEFS).args).toEqual({})
  })
})
