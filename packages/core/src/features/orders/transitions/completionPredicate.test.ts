import { describe, expect, it } from "vitest"
import { orderCompletion } from "./completionGuard"

describe("orderCompletion", () => {
  it("blocks an order that is not open", () => {
    expect(orderCompletion({ state: "cancelled", fullyPaid: true, leftToShip: false })).toEqual({
      canComplete: false,
      completeBlockedReason: "order cannot be completed: it is not open",
    })
  })

  it("blocks an order that is not fully paid", () => {
    expect(orderCompletion({ state: "placed", fullyPaid: false, leftToShip: false })).toEqual({
      canComplete: false,
      completeBlockedReason: "order cannot be completed: it is not fully paid",
    })
  })

  it("blocks an order with units left to ship", () => {
    expect(orderCompletion({ state: "placed", fullyPaid: true, leftToShip: true })).toEqual({
      canComplete: false,
      completeBlockedReason: "order cannot be completed: some items have not been shipped yet",
    })
  })

  it("allows a paid, fully shipped open order", () => {
    expect(orderCompletion({ state: "placed", fullyPaid: true, leftToShip: false })).toEqual({
      canComplete: true,
      completeBlockedReason: null,
    })
  })
})
