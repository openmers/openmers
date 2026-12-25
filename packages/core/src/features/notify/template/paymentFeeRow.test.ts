import { expect, it } from "vitest"
import { renderTemplate } from "../../../lib/template"
import { orderPlacedType } from "../types/order_placed"
import { withPaymentFeeRow } from "./paymentFeeRow"

const own = "<p>Kargo: {{shipping}}<br>Toplam: {{ total }}</p>"

it("adds the fee under shipping in a template written before it existed", () => {
  const html = withPaymentFeeRow(own, "tr")
  const data = { shipping: "₺60", paymentFee: "₺25", total: "₺85" }
  expect(renderTemplate(html, data)).toBe("<p>Kargo: ₺60<br>Ödeme ücreti: ₺25<br>Toplam: ₺85</p>")
  expect(renderTemplate(html, { shipping: "₺60", total: "₺60" })).toBe(
    "<p>Kargo: ₺60<br>Toplam: ₺60</p>",
  )
})

it("leaves a template alone that names the fee or shows no shipping", () => {
  const { html } = orderPlacedType.defaultTemplates.en
  expect(withPaymentFeeRow(html, "en")).toBe(html)
  expect(withPaymentFeeRow("<p>{{ total }}</p>", "en")).toBe("<p>{{ total }}</p>")
})
