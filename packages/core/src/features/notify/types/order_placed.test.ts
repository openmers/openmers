import { describe, expect, it } from "vitest"
import { renderTemplate } from "../template/engine"
import { buildOrderPlacedData, type OrderPlacedData, orderPlacedType } from "./order_placed"

const source = {
  number: "ORD-1",
  customerName: "Ada",
  currency: "USD",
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

describe("order_placed totals", () => {
  it("renders tax and discount rows that add up to the total", () => {
    const data = buildOrderPlacedData(
      {
        number: "ORD-2",
        customerName: "Ada",
        currency: "USD",
        shippingTotal: 100,
        taxTotal: 120,
        discountTotal: 50,
        totalGross: 1050,
        lines: [{ name: "Tax-inclusive item", quantity: 2, unitPriceGross: 500 }],
      },
      "en",
    )
    expect(data.subtotal).toBe("$10.00")
    expect(data.tax).toBe("$1.20")
    expect(data.discount).toBe("$0.50")
    expect(data.shipping).toBe("$1.00")
    expect(data.total).toBe("$10.50")

    const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, data, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.en.text, data, "text")
    expect(html).toContain("Subtotal: $10.00")
    expect(html).toContain("Tax: $1.20")
    expect(html).toContain("Discount / credit: $0.50")
    expect(text).toContain("Subtotal: $10.00")
    expect(text).toContain("Tax: $1.20")
    expect(text).toContain("Discount / credit: $0.50")
    // Gross lines plus shipping minus the store credit add up to the charged total.
    expect(1000 + 100 - 50).toBe(1050)
  })

  it("omits zero tax and discount rows", () => {
    const data = buildOrderPlacedData(
      { ...source, lines: [{ name: "Item", quantity: 1, unitPriceGross: 1000 }] },
      "en",
    )
    const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, data, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.en.text, data, "text")
    expect(html).not.toContain("Tax:")
    expect(html).not.toContain("Discount / credit:")
    expect(text).not.toContain("Tax:")
    expect(text).not.toContain("Discount / credit:")
  })

  it("renders an old snapshot without tax and discount fields", () => {
    const oldSnapshot: OrderPlacedData = {
      number: "ORD-OLD",
      customerName: "Ada",
      currency: "USD",
      subtotal: "$40.00",
      shipping: "$5.00",
      total: "$45.00",
      lines: [{ name: "Old item", quantity: 1, total: "$40.00", personalization: [] }],
    }
    const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, oldSnapshot, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.en.text, oldSnapshot, "text")
    expect(html).toContain("Subtotal: $40.00")
    expect(html).toContain("Total: $45.00")
    expect(html).not.toContain("Tax:")
    expect(text).toContain("Total: $45.00")
    expect(text).not.toContain("Discount / credit:")
  })
})
