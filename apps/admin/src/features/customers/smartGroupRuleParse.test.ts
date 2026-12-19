import { describe, expect, it } from "vitest"
import { RULE_MAX_CONDITIONS, RULE_MAX_DEPTH } from "./smartGroupRuleFields"
import { isEditableRule, parseRule } from "./smartGroupRuleParse"

const leaf = { field: "has_account", value: true }

/** A rule whose groups nest `levels` deep, counting the root as level 1. */
function nestedRule(levels: number): Record<string, unknown> {
  let rule: Record<string, unknown> = { all: [leaf] }
  for (let i = 1; i < levels; i += 1) rule = { all: [leaf, rule] }
  return rule
}

describe("parseRule", () => {
  it.each([null, undefined, 42, "x", []])("returns an empty group for %j", (raw) => {
    expect(parseRule(raw)).toMatchObject({ kind: "group", mode: "all", conditions: [] })
  })

  it("drops unknown and malformed items", () => {
    const group = parseRule({ all: ["x", null, { field: "nope" }, { field: 1 }, leaf] })
    expect(group.conditions).toEqual([
      { kind: "flag", field: "has_account", value: true, id: expect.any(String) },
    ])
  })

  it("falls back to defaults on bad leaf values", () => {
    const group = parseRule({ any: [{ field: "orders_count", op: "!!", value: {} }] })
    expect(group.mode).toBe("any")
    expect(group.conditions[0]).toMatchObject({ kind: "count", op: ">=", value: "0" })
  })

  it("keeps nested groups and drops empty ones", () => {
    const group = parseRule({ all: [leaf, { any: [leaf] }, { all: [] }] })
    expect(group.conditions).toHaveLength(2)
    expect(group.conditions[1]).toMatchObject({ kind: "group", mode: "any" })
  })

  it("puts a root any list into a nested any group", () => {
    const group = parseRule({ all: [leaf], any: [leaf] })
    expect(group.mode).toBe("all")
    expect(group.conditions[1]).toMatchObject({ kind: "group", mode: "any" })
  })

  it("caps the number of leaves", () => {
    const group = parseRule({ all: Array.from({ length: RULE_MAX_CONDITIONS + 3 }, () => leaf) })
    expect(group.conditions).toHaveLength(RULE_MAX_CONDITIONS)
  })
})

describe("isEditableRule", () => {
  it("refuses non-objects", () => {
    expect(isEditableRule(null)).toBe(false)
    expect(isEditableRule([])).toBe(false)
  })

  it("accepts nesting up to the depth limit and refuses one past it", () => {
    expect(isEditableRule(nestedRule(RULE_MAX_DEPTH))).toBe(true)
    expect(isEditableRule(nestedRule(RULE_MAX_DEPTH + 1))).toBe(false)
  })

  it("allows mixed all/any only at the root with a flat any list", () => {
    expect(isEditableRule({ all: [leaf], any: [leaf] })).toBe(true)
    expect(isEditableRule({ all: [leaf], any: [{ all: [leaf] }] })).toBe(false)
    expect(isEditableRule({ all: [{ all: [leaf], any: [leaf] }] })).toBe(false)
  })
})
