import { describe, expect, it } from "vitest"
import { renderTemplate } from "../../../lib/template"
import { buildOrderPlacedData, type OrderPlacedData, orderPlacedType } from "./order_placed"

const source = {
  number: "ORD-1",
  customerName: "Ada",
  currency: "USD",
  shippingTotal: 0,
  totalGross: 1000,
  lines: [],
}

it("lists what a set holds, for the whole line", () => {
  const set = { name: "Gift set", quantity: 2, unitPriceGross: 500 }
  const setParts = [{ name: "Coffee", quantity: 3 }]
  const data = buildOrderPlacedData({ ...source, lines: [{ ...set, setParts }] }, "en")
  const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, data, "html")
  const text = renderTemplate(orderPlacedType.defaultTemplates.tr.text, data, "text")
  expect(html).toContain("<small>6 &times; Coffee</small>")
  expect(text).toContain("\n  6 x Coffee\n")
})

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
  it("renders rows that add up to the total, then the tax and discount already inside it", () => {
    const data = buildOrderPlacedData(
      {
        number: "ORD-2",
        customerName: "Ada",
        currency: "USD",
        shippingTotal: 100,
        taxTotal: 120,
        discountTotal: 50,
        totalGross: 1050,
        lines: [{ name: "Item, after its discount", quantity: 2, unitPriceGross: 475 }],
      },
      "en",
    )
    expect(data.subtotal).toBe("$9.50")
    expect(data.tax).toBe("$1.20")
    expect(data.discount).toBe("$0.50")
    expect(data.shipping).toBe("$1.00")
    expect(data.total).toBe("$10.50")

    const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, data, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.en.text, data, "text")
    expect(html).toContain("Subtotal: $9.50")
    expect(html).toContain("Includes tax: $1.20")
    expect(html).toContain("Discount already applied: $0.50")
    expect(text).toContain("Subtotal: $9.50")
    expect(text).toContain("Includes tax: $1.20")
    expect(text).toContain("Discount already applied: $0.50")
    expect(html).not.toContain("Payment fee")
  })

  it("shows the fee of the payment method next to the shipping", () => {
    const data = buildOrderPlacedData(
      {
        ...source,
        shippingTotal: 700,
        paymentFee: 200,
        totalGross: 1700,
        lines: [{ name: "Item", quantity: 1, unitPriceGross: 1000 }],
      },
      "tr",
    )
    const html = renderTemplate(orderPlacedType.defaultTemplates.tr.html, data, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.tr.text, data, "text")
    expect(html).toContain(`Kargo: ${data.shipping}<br>Ödeme ücreti: ${data.paymentFee}<br>`)
    expect(text).toContain(`Kargo: ${data.shipping}\nÖdeme ücreti: ${data.paymentFee}\nToplam`)
    expect([data.shipping, data.paymentFee]).toEqual([
      expect.stringContaining("5,00"),
      expect.stringContaining("2,00"),
    ])
  })

  it("omits zero tax and discount rows", () => {
    const data = buildOrderPlacedData(
      { ...source, lines: [{ name: "Item", quantity: 1, unitPriceGross: 1000 }] },
      "en",
    )
    const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, data, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.en.text, data, "text")
    expect(html).not.toContain("Includes tax")
    expect(html).not.toContain("Discount already applied")
    expect(text).not.toContain("Includes tax")
    expect(text).not.toContain("Discount already applied")
  })

  it("renders an old snapshot without tax and discount fields", () => {
    const oldSnapshot: OrderPlacedData = {
      number: "ORD-OLD",
      customerName: "Ada",
      currency: "USD",
      subtotal: "$40.00",
      shipping: "$5.00",
      total: "$45.00",
      lines: [
        { name: "Old item", quantity: 1, total: "$40.00", personalization: [], contents: [] },
      ],
    }
    const html = renderTemplate(orderPlacedType.defaultTemplates.en.html, oldSnapshot, "html")
    const text = renderTemplate(orderPlacedType.defaultTemplates.en.text, oldSnapshot, "text")
    expect(html).toContain("Subtotal: $40.00")
    expect(html).toContain("Total: $45.00")
    expect(html).not.toContain("Includes tax")
    expect(text).toContain("Total: $45.00")
    expect(text).not.toContain("Discount already applied")
  })
})
