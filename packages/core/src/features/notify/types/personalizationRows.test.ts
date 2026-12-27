import { describe, expect, it } from "vitest"
import { personalizationLabels, personalizationRows } from "../../../lib/personalization"
import { renderTemplate } from "../../../lib/template"
import { buildOrderDeliveredData, orderDeliveredType } from "./order_delivered"
import { buildOrderPlacedData, orderPlacedType } from "./order_placed"
import { buildOrderShippedData, orderShippedType } from "./order_shipped"
import { buildReturnApprovedData, returnApprovedType } from "./return_approved"

const VALUES = { engraving: "<b>Ada</b>", gift: true, photo: "med_0123456789AB" }

/** Every order e-mail that lists lines must print the rows under its line. */
const ORDER_TYPES = [orderPlacedType, orderDeliveredType, orderShippedType, returnApprovedType]

const line = { name: "Pen", quantity: 1, personalization: personalizationRows(VALUES, {}, "en") }

const DATA = {
  order_placed: buildOrderPlacedData(
    {
      number: "ORD-1",
      customerName: "Ada",
      currency: "USD",
      shippingTotal: 0,
      totalGross: 1000,
      lines: [{ ...line, unitPriceGross: 1000 }],
    },
    "en",
  ),
  order_delivered: buildOrderDeliveredData({ number: "ORD-1", customerName: "Ada", lines: [line] }),
  order_shipped: buildOrderShippedData({ number: "ORD-1", customerName: "Ada", lines: [line] }),
  return_approved: buildReturnApprovedData({ number: "ORD-1", customerName: "Ada", lines: [line] }),
}

describe("personalizationRows", () => {
  it("prints key/value rows with yes for a checked boolean", () => {
    expect(personalizationRows({ engraving: "Ada", gift: true, copies: 2 }, {}, "en")).toEqual([
      { label: "engraving", value: "Ada" },
      { label: "gift", value: "yes" },
      { label: "copies", value: "2" },
    ])
  })

  it("hides an uploaded image's media id", () => {
    expect(personalizationRows({ photo: "med_0123456789AB" }, {}, "en")).toEqual([
      { label: "photo", value: "image attached" },
    ])
  })

  it("uses the labels of the product, in the language of the order", () => {
    const labels = personalizationLabels(
      '{"engraving":{"en":"Engraving","tr":"Kazıma"},"gift":"Hediye paketi"}',
      "tr",
    )
    expect(personalizationRows({ engraving: "Ada", gift: true, old: "x" }, labels, "tr")).toEqual([
      { label: "Kazıma", value: "Ada" },
      { label: "Hediye paketi", value: "evet" },
      { label: "old", value: "x" },
    ])
  })

  it("returns no rows for null or an empty object", () => {
    expect(personalizationRows(null, {}, "en")).toEqual([])
    expect(personalizationRows(undefined, {}, "en")).toEqual([])
    expect(personalizationRows({}, {}, "en")).toEqual([])
  })
})

describe("order e-mail personalization", () => {
  for (const definition of ORDER_TYPES) {
    it(`${definition.code}: prints escaped key/value rows under each line`, () => {
      const data = DATA[definition.code as keyof typeof DATA]
      const html = renderTemplate(definition.defaultTemplates.en.html, data, "html")
      expect(html).toContain("engraving: &lt;b&gt;Ada&lt;/b&gt;")
      expect(html).toContain("gift: yes")
      expect(html).toContain("photo: image attached")
      expect(html).not.toContain("<b>Ada</b>")
    })
  }
})
