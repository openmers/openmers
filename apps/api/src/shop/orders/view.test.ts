import type { OrderView } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { orderView } from "./view"

function coreOrder(overrides: Partial<OrderView> = {}): OrderView {
  return {
    publicId: "ord_1",
    number: "1001",
    state: "placed",
    paymentStatus: "paid",
    fulfillmentStatus: "unfulfilled",
    currency: "USD",
    subtotalNet: 4000,
    taxTotal: 500,
    totalGross: 5000,
    discountTotal: 100,
    shippingTotal: 600,
    paymentFee: 0,
    tip: 0,
    stockException: false,
    hasPersonalization: false,
    placedAt: 0,
    tags: [],
    company: null,
    paymentTermsDays: 30,
    lang: "en",
    shippingAddress: null,
    lines: [],
    payments: [],
    fulfillments: [],
    ...overrides,
  }
}

const ctx = { platform: {} as never, now: 0 }

describe("shop order view mapping", () => {
  it("passes the company payment terms to the contract shape", async () => {
    const mapped = await orderView(ctx, coreOrder({ paymentTermsDays: 30 }))
    expect(mapped.paymentTermsDays).toBe(30)
  })

  it("keeps null when the order has no payment terms", async () => {
    const mapped = await orderView(ctx, coreOrder({ paymentTermsDays: null }))
    expect(mapped.paymentTermsDays).toBeNull()
  })
})
