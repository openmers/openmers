import { describe, expect, it } from "vitest"
import {
  buildRule,
  countLeaves,
  defaultRuleDraft,
  emptyCondition,
  emptyGroup,
  isEditableRule,
  parseRule,
  type SmartRuleGroup,
  toRuleValue,
} from "./smartGroupRule"

const nestedRule = {
  all: [
    { field: "orders_count", op: ">=", value: 2 },
    { field: "total_paid", currency: "usd", op: ">=", value: 10000 },
    { field: "consent", channel: "email", purpose: "marketing", value: "granted" },
    {
      any: [
        { field: "tag", op: "in", value: ["VIP", "wholesale"] },
        { field: "country", op: "in", value: ["us", "de"] },
      ],
    },
  ],
}

describe("smart group rule mapping", () => {
  it("builds the default draft into the stored rule shape", () => {
    const { rule, errors } = buildRule(defaultRuleDraft())
    expect(errors).toEqual([])
    expect(rule).toEqual({ all: [{ field: "orders_count", op: ">=", value: 1 }] })
  })

  it("parses a nested rule into editable drafts", () => {
    const draft = parseRule(nestedRule)
    expect(draft.mode).toBe("all")
    expect(draft.conditions).toHaveLength(4)
    expect(draft.conditions[0]).toMatchObject({ kind: "count", value: "2" })
    expect(draft.conditions[1]).toMatchObject({
      kind: "total_paid",
      currency: "USD",
      value: "10000",
    })
    expect(draft.conditions[3]).toMatchObject({
      kind: "group",
      mode: "any",
      conditions: [
        { kind: "label", field: "tag", op: "in", value: "VIP, wholesale" },
        { kind: "country", value: "US, DE" },
      ],
    })
  })

  it("round-trips a parsed rule through the builder mapping", () => {
    expect(toRuleValue(parseRule(nestedRule))).toEqual({
      all: [
        { field: "orders_count", op: ">=", value: 2 },
        { field: "total_paid", currency: "USD", op: ">=", value: 10000 },
        { field: "consent", channel: "email", purpose: "marketing", value: "granted" },
        {
          any: [
            { field: "tag", op: "in", value: ["VIP", "wholesale"] },
            { field: "country", op: "in", value: ["US", "DE"] },
          ],
        },
      ],
    })
  })

  it("drops unknown fields and non-object rules instead of throwing", () => {
    const unknown = parseRule({ all: [{ field: "lifetime_value", op: ">=", value: 1 }] })
    expect(unknown.mode).toBe("all")
    expect(unknown.conditions).toEqual([])
    expect(parseRule("nope").conditions).toEqual([])
    expect(
      parseRule({ all: [{ field: "orders_count", op: ">", value: 1 }] }).conditions[0],
    ).toMatchObject({ kind: "count", op: ">=", value: "1" })
  })

  it("reports incomplete conditions with readable errors", () => {
    const empty = buildRule(emptyGroup())
    expect(empty.errors[0]).toMatch(/add at least one condition/)

    const group: SmartRuleGroup = {
      kind: "group",
      mode: "all",
      conditions: [
        emptyCondition("total_paid"),
        emptyCondition("country"),
        emptyCondition("source"),
      ],
    }
    if (group.conditions[0]?.kind === "total_paid") group.conditions[0].currency = "US"
    if (group.conditions[2]?.kind === "source") group.conditions[2].value = []
    const errors = buildRule(group).errors.join("\n")
    expect(errors).toMatch(/valid amount/)
    expect(errors).toMatch(/currency code/)
    expect(errors).toMatch(/country code/)
    expect(errors).toMatch(/at least one source/)
  })

  it("keeps whole-number validation strict", () => {
    const group = defaultRuleDraft()
    if (group.conditions[0]?.kind === "count") group.conditions[0].value = "1.5"
    expect(buildRule(group).errors.join("\n")).toMatch(/whole number/)
  })

  it("counts nested leaves for the condition budget", () => {
    expect(countLeaves(defaultRuleDraft())).toBe(1)
    expect(countLeaves(parseRule(nestedRule))).toBe(5)
  })

  it("round-trips rules nested three and four levels deep", () => {
    const leaf = { field: "orders_count", op: ">=", value: 1 }
    const nest = (depth: number): Record<string, unknown> =>
      depth <= 1 ? { all: [leaf] } : { any: [leaf, nest(depth - 1)] }
    for (const depth of [3, 4]) {
      const stored = nest(depth)
      const draft = parseRule(stored)
      expect(buildRule(draft).errors).toEqual([])
      expect(toRuleValue(draft)).toEqual(stored)
      expect(isEditableRule(stored)).toBe(true)
    }
  })

  it("refuses rules nested deeper than the maximum instead of dropping them", () => {
    const leaf = { field: "orders_count", op: ">=", value: 1 }
    let stored: Record<string, unknown> = { all: [leaf] }
    for (let level = 0; level < 5; level += 1) stored = { any: [leaf, stored] }
    expect(isEditableRule(stored)).toBe(false)
  })
})

describe("isEditableRule", () => {
  const leaf = { field: "has_account", value: true }

  it("refuses shapes the builder would change", () => {
    expect(isEditableRule({ all: [leaf], any: [leaf] })).toBe(true)
    expect(isEditableRule({ all: [{ any: [leaf] }] })).toBe(true)
    expect(isEditableRule({ all: [{ all: [leaf], any: [leaf] }] })).toBe(false)
    expect(isEditableRule({ all: [leaf], any: [{ all: [leaf] }] })).toBe(false)
  })
})
