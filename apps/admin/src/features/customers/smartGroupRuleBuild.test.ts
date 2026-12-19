import { describe, expect, it } from "vitest"
import { buildRule, toRuleValue } from "./smartGroupRuleBuild"
import {
  RULE_MAX_CONDITIONS,
  RULE_MAX_DEPTH,
  type SmartRuleCondition,
  type SmartRuleGroup,
} from "./smartGroupRuleFields"

const all = (...conditions: SmartRuleCondition[]): SmartRuleGroup => ({
  kind: "group",
  mode: "all",
  conditions,
})
const count = (value: string): SmartRuleCondition => ({
  kind: "count",
  field: "orders_count",
  op: ">=",
  value,
})
const flag: SmartRuleCondition = { kind: "flag", field: "has_account", value: true }

/** A group chain of `levels` groups (the root included) ending in one flag leaf. */
const nested = (levels: number): SmartRuleGroup => {
  let group = all(flag)
  for (let i = 1; i < levels; i += 1) group = all(group)
  return group
}

describe("toRuleValue", () => {
  it("coerces empty and negative integers to zero", () => {
    expect(toRuleValue(all(count(""), count("-3"), count(" 7 "), count("abc")))).toEqual({
      all: [0, 0, 7, 0].map((value) => ({ field: "orders_count", op: ">=", value })),
    })
  })

  it("splits lists, dropping empty items, and uppercases countries", () => {
    const rule = toRuleValue(
      all(
        { kind: "country", value: " us,, de , ,tr," },
        { kind: "label", field: "tag", op: "in", value: ",vip,, gold ," },
      ),
    )
    expect(rule).toEqual({
      all: [
        { field: "country", op: "in", value: ["US", "DE", "TR"] },
        { field: "tag", op: "in", value: ["vip", "gold"] },
      ],
    })
  })

  it("trims and uppercases the total paid currency", () => {
    const rule = toRuleValue(
      all({ kind: "total_paid", currency: "  eur ", op: ">=", value: "1500" }),
    )
    expect(rule).toEqual({ all: [{ field: "total_paid", currency: "EUR", op: ">=", value: 1500 }] })
  })

  it("nests groups under their own mode key", () => {
    const inner: SmartRuleGroup = { kind: "group", mode: "any", conditions: [flag] }
    expect(toRuleValue(all(inner))).toEqual({
      all: [{ any: [{ field: "has_account", value: true }] }],
    })
  })
})

describe("buildRule", () => {
  it("accepts a valid rule", () => {
    expect(buildRule(all(count("2"), flag)).errors).toEqual([])
  })

  it("reports per-condition errors with paths", () => {
    const { errors } = buildRule(
      all(
        count("-1"),
        { kind: "total_paid", currency: "EU", op: ">=", value: "" },
        { kind: "country", value: " , " },
        { kind: "country", value: "US,DEU" },
        { kind: "label", field: "tag", op: "in", value: "," },
        { kind: "source", op: "in", value: [] },
        all(),
      ),
    )
    expect(errors).toEqual([
      "rule.all[0]: enter a whole number.",
      "rule.all[1]: enter an amount in minor units.",
      "rule.all[1]: enter a three-letter currency code.",
      "rule.all[2]: add at least one country code.",
      "rule.all[3]: country codes must be two letters.",
      "rule.all[4]: add at least one value.",
      "rule.all[5]: pick at least one source.",
      "rule.all[6]: add at least one condition.",
    ])
  })

  it("allows nesting up to RULE_MAX_DEPTH and rejects one level more", () => {
    expect(buildRule(nested(RULE_MAX_DEPTH)).errors).toEqual([])
    const deep = buildRule(nested(RULE_MAX_DEPTH + 1)).errors
    expect(deep).toHaveLength(1)
    expect(deep[0]).toMatch(/: nesting is too deep\.$/)
  })

  it("caps the leaf count at RULE_MAX_CONDITIONS", () => {
    const leaves = (n: number) => all(...Array.from({ length: n }, () => flag))
    expect(buildRule(leaves(RULE_MAX_CONDITIONS)).errors).toEqual([])
    expect(buildRule(leaves(RULE_MAX_CONDITIONS + 1)).errors).toEqual([
      `rule: at most ${RULE_MAX_CONDITIONS} conditions are allowed.`,
    ])
  })

  it("counts leaves across nested groups", () => {
    const half = Math.ceil((RULE_MAX_CONDITIONS + 1) / 2)
    const group = all(...Array.from({ length: half }, () => flag))
    expect(buildRule(all(group, group)).errors).toContain(
      `rule: at most ${RULE_MAX_CONDITIONS} conditions are allowed.`,
    )
  })

  it("still returns the built rule when there are errors", () => {
    expect(buildRule(all(count("x"))).rule).toEqual({
      all: [{ field: "orders_count", op: ">=", value: 0 }],
    })
  })
})
