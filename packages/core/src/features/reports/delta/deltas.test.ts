import { describe, expect, it } from "vitest"
import {
  cancelledProducts,
  cancelledSales,
  placedProducts,
  placedSales,
  refundProducts,
  refundSales,
} from "./deltas"

const totals = { gross: 1200, discount: 100, net: 1000, tax: 180, shipping: 20 }
const lines = [
  { id: 1, variantId: 7, quantity: 2, unitPriceNet: 300 },
  { id: 2, variantId: 8, quantity: 1, unitPriceNet: 400 },
]
const numericKeys = [
  "orderCount",
  "gross",
  "discount",
  "net",
  "tax",
  "shipping",
  "refundedAmount",
  "refundCount",
] as const

describe("sales deltas", () => {
  it("books a placed order with one order and its totals", () => {
    expect(placedSales("2026-01-02", 3, "EUR", totals)).toEqual({
      day: "2026-01-02",
      channelId: 3,
      currency: "EUR",
      orderCount: 1,
      ...totals,
      refundedAmount: 0,
      refundCount: 0,
    })
  })

  it("cancels as the exact negation of the placed delta", () => {
    const placed = placedSales("2026-01-02", 3, "EUR", totals)
    const cancelled = cancelledSales("2026-01-02", 3, "EUR", totals)
    expect(cancelled.day).toBe(placed.day)
    expect(cancelled.channelId).toBe(placed.channelId)
    expect(cancelled.currency).toBe(placed.currency)
    for (const key of numericKeys) expect(cancelled[key] + placed[key]).toBe(0)
    expect(cancelled.orderCount).toBe(-1)
  })

  it("refunds only touch the refund columns", () => {
    expect(refundSales("2026-01-05", 3, "EUR", 250)).toEqual({
      day: "2026-01-05",
      channelId: 3,
      currency: "EUR",
      orderCount: 0,
      gross: 0,
      discount: 0,
      net: 0,
      tax: 0,
      shipping: 0,
      refundedAmount: 250,
      refundCount: 1,
    })
  })
})

describe("product deltas", () => {
  it("books quantity and net amount per line", () => {
    expect(placedProducts("2026-01-02", 3, "EUR", lines)).toEqual([
      {
        day: "2026-01-02",
        channelId: 3,
        currency: "EUR",
        variantId: 7,
        quantity: 2,
        netAmount: 600,
        refundedQuantity: 0,
      },
      {
        day: "2026-01-02",
        channelId: 3,
        currency: "EUR",
        variantId: 8,
        quantity: 1,
        netAmount: 400,
        refundedQuantity: 0,
      },
    ])
  })

  it("cancels each line as the negation of the placed line", () => {
    const placed = placedProducts("2026-01-02", 3, "EUR", lines)
    const cancelled = cancelledProducts("2026-01-02", 3, "EUR", lines)
    expect(cancelled).toHaveLength(placed.length)
    cancelled.forEach((row, index) => {
      expect(row.variantId).toBe(placed[index]?.variantId)
      expect(row.quantity).toBe(-(placed[index]?.quantity ?? 0))
      expect(row.netAmount).toBe(-(placed[index]?.netAmount ?? 0))
      expect(row.refundedQuantity).toBe(0)
    })
  })

  it("refunds set only the refunded quantity", () => {
    expect(refundProducts("2026-01-05", 3, "EUR", [{ variantId: 7, quantity: 1 }])).toEqual([
      {
        day: "2026-01-05",
        channelId: 3,
        currency: "EUR",
        variantId: 7,
        quantity: 0,
        netAmount: 0,
        refundedQuantity: 1,
      },
    ])
    expect(refundProducts("2026-01-05", 3, "EUR", [])).toEqual([])
  })
})
