import { describe, expect, it } from "vitest"
import { renderTemplate } from "../template/engine"
import { buildOrderPlacedData, orderPlacedType } from "./order_placed"

const source = {
  number: "ORD-1",
  customerName: "Ada",
  currency: "USD",
  subtotalNet: 1000,
  shippingTotal: 0,
  totalGross: 1000,
  lines: [],
}

describe("order_placed payment terms", () => {
  it("prints the company payment terms in html and text when set", () => {
    const data = buildOrderPlacedData({ ...source, paymentTermsDays: 30 }, "en")
    const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, data, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.en.text, data, "text")
    expect(html).toContain("Payment terms: Net 30 days")
    expect(text).toContain("Payment terms: Net 30 days")
  })

  it("omits the payment terms line when the order has none", () => {
    const data = buildOrderPlacedData({ ...source, paymentTermsDays: null }, "en")
    const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, data, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.en.text, data, "text")
    expect(html).not.toContain("Payment terms")
    expect(text).not.toContain("Payment terms")
  })
})
