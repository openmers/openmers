import { describe, expect, it } from "vitest"
import {
  fulfillmentStatusLabel,
  orderStateLabel,
  paymentStateLabel,
  paymentStatusLabel,
  shipmentStateLabel,
} from "./orderLabels"

describe("order labels", () => {
  it("maps order, payment and fulfillment statuses", () => {
    expect(orderStateLabel("placed")).toBe("Placed")
    expect(orderStateLabel("cancelled")).toBe("Cancelled")
    expect(paymentStatusLabel("awaiting")).toBe("Awaiting payment")
    expect(paymentStatusLabel("awaiting", "cancelled")).toBe("Not paid")
    expect(paymentStatusLabel("paid", "cancelled")).toBe("Paid")
    expect(paymentStatusLabel("partially_refunded")).toBe("Partially refunded")
    expect(fulfillmentStatusLabel("unfulfilled")).toBe("Not shipped")
    expect(fulfillmentStatusLabel("partially_fulfilled")).toBe("Partially shipped")
  })

  it("maps single payment and shipment states", () => {
    expect(paymentStateLabel("settled")).toBe("Paid")
    expect(paymentStateLabel("declined")).toBe("Declined")
    expect(shipmentStateLabel("pending")).toBe("Preparing")
    expect(shipmentStateLabel("delivered")).toBe("Delivered")
  })

  it("never calls an order that is collected shipped", () => {
    expect(fulfillmentStatusLabel("unfulfilled", true)).toBe("Preparing")
    expect(fulfillmentStatusLabel("fulfilled", true)).toBe("Ready for pickup")
    expect(shipmentStateLabel("shipped", true)).toBe("Ready for pickup")
    expect(shipmentStateLabel("delivered", true)).toBe("Picked up")
    expect(shipmentStateLabel("cancelled", true)).toBe("Cancelled")
  })

  it("falls back to the raw value", () => {
    expect(orderStateLabel("archived")).toBe("archived")
    expect(paymentStatusLabel("toString")).toBe("toString")
    expect(shipmentStateLabel("constructor")).toBe("constructor")
  })
})
