import { describe, expect, it } from "vitest"
import { buildAddManyResult } from "./addMany/buildAddManyResult"
import {
  parseQuickOrderCsv,
  QUICK_ORDER_MAX_CHARS,
  QUICK_ORDER_MAX_ERRORS,
} from "./addMany/parseQuickOrderCsv"
import { minOrderTotal } from "./rules/minOrderTotal"
import { qtyRules } from "./rules/qtyRules"

describe("cart rules", () => {
  it("minOrderTotal", () => {
    expect(minOrderTotal(500, null)).toEqual({ ok: true })
    expect(minOrderTotal(500, 1000)).toEqual({ ok: false, shortBy: 500 })
    expect(minOrderTotal(1000, 1000)).toEqual({ ok: true })
  })
  it("qtyRules", () => {
    const rule = { min: 6, step: 6, max: 60 }
    expect(qtyRules(12, rule)).toEqual({ ok: true })
    expect(qtyRules(3, rule)).toEqual({ ok: false, code: "BELOW_MIN" })
    expect(qtyRules(66, rule)).toEqual({ ok: false, code: "ABOVE_MAX" })
    expect(qtyRules(13, rule)).toEqual({ ok: false, code: "NOT_MULTIPLE" })
  })
})

describe("quick order", () => {
  it("parses rows and reports bad lines", () => {
    const parsed = parseQuickOrderCsv("sku,qty\nA1,2\n\n# note\nB2;3\nC3,0\n,4")
    expect(parsed.rows).toEqual([
      { sku: "A1", quantity: 2 },
      { sku: "B2", quantity: 3 },
    ])
    expect(parsed.errors.map((e) => e.line)).toEqual([6, 7])
    const lead = parseQuickOrderCsv("\n# export\nSKU,qty\nA1,2\nsku,qty")
    expect(lead.rows).toEqual([{ sku: "A1", quantity: 2 }])
    expect(lead.errors.map((e) => e.line)).toEqual([5])
  })
  it("accepts digit-only quantities within the line limit", () => {
    const parsed = parseQuickOrderCsv(
      "A,1e3\nB,0x10\nC,1.0\nD,10000\nE,9999\nF,99999999999999999999",
    )
    expect(parsed.rows).toEqual([{ sku: "E", quantity: 9999 }])
    expect(parsed.errors.map((e) => e.line)).toEqual([1, 2, 3, 4, 6])
    expect(parsed.errors[3]?.message).toMatch(/at most 9999/)
  })
  it("caps collected errors and input length", () => {
    expect(parseQuickOrderCsv("bad\n".repeat(200)).errors).toHaveLength(QUICK_ORDER_MAX_ERRORS)
    const long = parseQuickOrderCsv("x".repeat(QUICK_ORDER_MAX_CHARS + 1))
    expect(long.rows).toEqual([])
    expect(long.errors).toEqual([{ line: 0, message: expect.stringMatching(/longer than/) }])
  })
  it("classifies each row", () => {
    const lookup = new Map([
      ["A", [{ variantId: 1, inChannel: true }]],
      ["B", [{ variantId: 2, inChannel: false }]],
      [
        "C",
        [
          { variantId: 3, inChannel: true },
          { variantId: 4, inChannel: true },
        ],
      ],
    ])
    const rows = ["A", "B", "C", "D"].map((sku) => ({ sku, quantity: 1 }))
    expect(buildAddManyResult(rows, lookup).map((r) => r.status)).toEqual([
      "added",
      "not_in_channel",
      "multiple_error",
      "not_found",
    ])
  })
})
