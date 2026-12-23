import { describe, expect, it } from "vitest"
import type { OrderLineModel } from "./accountOrders"
import { parseReturnForm, returnableLines } from "./returnForm"

function line(overrides: Partial<OrderLineModel>): OrderLineModel {
  return {
    id: "ln_1",
    name: "Product",
    sku: null,
    quantity: 1,
    personalization: [],
    contents: [],
    returnableQuantity: 0,
    unitText: "€10.00",
    totalText: "€10.00",
    ...overrides,
  }
}

function form(entries: Record<string, string>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

const lines = [
  { id: "ln_1", quantity: 2 },
  { id: "ln_2", quantity: 1 },
]

describe("returnableLines", () => {
  it("keeps only lines with units left", () => {
    const kept = returnableLines([
      line({ id: "ln_1", returnableQuantity: 0 }),
      line({ id: "ln_2", returnableQuantity: 3 }),
    ])
    expect(kept.map((line) => line.id)).toEqual(["ln_2"])
  })
})

describe("parseReturnForm kind", () => {
  it("accepts withdrawal and other", () => {
    expect(parseReturnForm(form({ kind: "withdrawal", "quantity-ln_1": "1" }), lines)).toEqual({
      ok: true,
      lines: [{ orderLineId: "ln_1", quantity: 1 }],
      kind: "withdrawal",
    })
    expect(parseReturnForm(form({ kind: "other", "quantity-ln_1": "1" }), lines)).toMatchObject({
      ok: true,
      kind: "other",
    })
  })

  it("trims the kind and rejects unknown or missing values", () => {
    expect(parseReturnForm(form({ kind: " withdrawal ", "quantity-ln_1": "1" }), lines).ok).toBe(
      true,
    )
    expect(parseReturnForm(form({ "quantity-ln_1": "1" }), lines)).toEqual({
      ok: false,
      error: "invalid_kind",
    })
    expect(parseReturnForm(form({ kind: "refund", "quantity-ln_1": "1" }), lines)).toEqual({
      ok: false,
      error: "invalid_kind",
    })
  })
})

describe("parseReturnForm quantity", () => {
  it("requires at least one selected line and treats 0 as not returned", () => {
    expect(parseReturnForm(form({ kind: "other", "quantity-ln_1": "0" }), lines)).toEqual({
      ok: false,
      error: "no_items",
    })
    expect(parseReturnForm(form({ kind: "other" }), lines)).toEqual({
      ok: false,
      error: "no_items",
    })
  })

  it("rejects non-whole and negative quantities", () => {
    for (const value of ["abc", "-1", "1.5", "2e0"]) {
      expect(parseReturnForm(form({ kind: "other", "quantity-ln_1": value }), lines)).toEqual({
        ok: false,
        error: "invalid_quantity",
      })
    }
  })

  it("rejects a quantity above the line limit", () => {
    expect(parseReturnForm(form({ kind: "other", "quantity-ln_1": "3" }), lines)).toEqual({
      ok: false,
      error: "quantity_too_large",
    })
  })

  it("ignores unknown line fields and collects multiple selected lines", () => {
    expect(
      parseReturnForm(
        form({ kind: "other", "quantity-ln_1": "2", "quantity-ln_2": "1", "quantity-ln_x": "5" }),
        lines,
      ),
    ).toEqual({
      ok: true,
      lines: [
        { orderLineId: "ln_1", quantity: 2 },
        { orderLineId: "ln_2", quantity: 1 },
      ],
      kind: "other",
    })
  })
})

describe("parseReturnForm reason", () => {
  it("omits an empty reason and keeps a trimmed one", () => {
    expect(
      parseReturnForm(form({ kind: "other", "quantity-ln_1": "1", reason: "  " }), lines),
    ).toEqual({ ok: true, lines: [{ orderLineId: "ln_1", quantity: 1 }], kind: "other" })
    expect(
      parseReturnForm(form({ kind: "other", "quantity-ln_1": "1", reason: "  broken  " }), lines),
    ).toEqual({
      ok: true,
      lines: [{ orderLineId: "ln_1", quantity: 1 }],
      kind: "other",
      reason: "broken",
    })
  })

  it("accepts 500 characters and rejects 501", () => {
    expect(
      parseReturnForm(form({ kind: "other", "quantity-ln_1": "1", reason: "x".repeat(500) }), lines)
        .ok,
    ).toBe(true)
    expect(
      parseReturnForm(
        form({ kind: "other", "quantity-ln_1": "1", reason: "x".repeat(501) }),
        lines,
      ),
    ).toEqual({ ok: false, error: "reason_too_long" })
  })
})
