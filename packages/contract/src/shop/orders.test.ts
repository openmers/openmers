import { describe, expect, it } from "vitest"
import { orderViewSchema } from "./orders"

const base = {
  id: "ord_1",
  number: "1001",
  state: "placed",
  paymentStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  currency: "USD",
  totalGross: 5000,
  hasPersonalization: false,
  stockException: false,
  placedAt: 0,
  subtotalNet: 4000,
  taxTotal: 500,
  discountTotal: 100,
  shippingTotal: 600,
  paymentFee: 0,
  tip: 0,
  shippingAddress: null,
  paymentMethod: null,
  info: [],
  lines: [],
  payments: [],
  fulfillments: [],
}

describe("shop order view contract", () => {
  it("accepts paymentTermsDays as a number or null", () => {
    expect(orderViewSchema.parse({ ...base, paymentTermsDays: 30 }).paymentTermsDays).toBe(30)
    expect(orderViewSchema.parse({ ...base, paymentTermsDays: null }).paymentTermsDays).toBeNull()
  })

  it("requires paymentTermsDays", () => {
    expect(() => orderViewSchema.parse(base)).toThrow()
  })
})
