import { describe, expect, it } from "vitest"
import type { OrderView } from "../orders"
import { buildReturnLabel } from "./buildDocument"
import type { ReturnLabelInput } from "./render/returnLabel"

const pen = {
  publicId: "orl_1",
  name: "Pen",
  sku: "PEN-1",
  quantity: 2,
  returnableQuantity: 2,
  shippableQuantity: 0,
  unitPriceNet: 500,
  unitPriceGross: 600,
  personalization: null,
  labels: {},
  contents: [],
  warehouses: [],
}

const order = (over: Partial<OrderView> = {}): OrderView => ({
  publicId: "ord_0000000001",
  number: "2025-000001",
  state: "placed",
  paymentStatus: "paid",
  fulfillmentStatus: "fulfilled",
  currency: "USD",
  subtotalNet: 1000,
  taxTotal: 200,
  totalGross: 1200,
  discountTotal: 0,
  shippingTotal: 0,
  paymentFee: 0,
  tip: 0,
  stockException: false,
  hasPersonalization: false,
  tags: [],
  paymentTermsDays: null,
  placedAt: Date.UTC(2025, 0, 2),
  lang: "en",
  shippingAddress: { firstName: "Ada", lastName: "Lovelace", city: "London" },
  lines: [pen],
  payments: [],
  fulfillments: [],
  ...over,
})

const ret = (over: Partial<ReturnLabelInput> = {}): ReturnLabelInput => ({
  publicId: "ret_1",
  returnCode: null,
  state: "approved",
  reason: "Too small",
  createdAt: Date.UTC(2025, 0, 9),
  lines: [{ orderLinePublicId: "orl_1", quantity: 1 }],
  ...over,
})

describe("buildReturnLabel", () => {
  it("prints the return, order, customer, items and status", () => {
    const { html, filename } = buildReturnLabel(ret(), order(), "Shop")
    for (const text of ["Return label", "ret_1", "2025-000001", "2025-01-09", "Ada Lovelace"]) {
      expect(html).toContain(text)
    }
    expect(html).toContain('Pen</td><td>PEN-1</td><td class="num">1</td>')
    expect(html).toContain("Too small")
    expect(html).toContain("Status: approved")
    expect(html).not.toContain("$")
    expect(html.match(/<div/g)?.length).toBe(html.match(/<\/div>/g)?.length)
    expect(filename).toBe("return-label-ret_1.html")
  })

  it("prints the return date in the channel time zone", () => {
    const at = ret({ createdAt: Date.UTC(2026, 0, 1, 21, 30) })
    const { html } = buildReturnLabel(at, order(), "Shop", undefined, "Europe/Istanbul")
    expect(html).toContain("2026-01-02")
    expect(html).not.toContain("2026-01-01")
  })

  it("escapes every value and sanitizes the file name", () => {
    const { html, filename } = buildReturnLabel(
      ret({ returnCode: "../<b>x", reason: "<script>alert(1)</script>", state: "<i>" }),
      order({
        number: '"><img src=x>',
        shippingAddress: { firstName: "<img src=x onerror=alert(1)>", city: "A & B" },
        lines: [{ ...pen, name: "<script>x</script>", sku: '"><b>y' }],
      }),
      "<b>Shop</b>",
    )
    expect(html).not.toMatch(/<script|<img|<b>|<i>/)
    expect(html).toContain("&lt;script&gt;alert(1)")
    expect(html).toContain("A &amp; B")
    expect(filename).toBe("return-label-..-b-x.html")
  })

  it("prints a return-to block and logo from the store settings, escaped", () => {
    const store = { address: "Depot <1>\nIstanbul", logoUrl: "https://cdn.test/logo.png" }
    const { html } = buildReturnLabel(ret(), order(), "Shop", store)
    expect(html).toContain("<h2>Return to</h2>Depot &lt;1&gt;<br>Istanbul</section>")
    expect(html).toContain('<img src="https://cdn.test/logo.png" alt="Shop" height="48">')
    expect(buildReturnLabel(ret(), order({ lang: "tr" }), "S", store).html).toContain("İade adresi")
    const plain = buildReturnLabel(ret(), order(), "Shop").html
    expect(plain).not.toContain("Return to")
    expect(buildReturnLabel(ret(), order(), "Shop", { address: "", logoUrl: null }).html).toBe(
      plain,
    )
  })

  it("prints Turkish labels and omits the customer block without an address", () => {
    const { html } = buildReturnLabel(ret(), order({ lang: "tr", shippingAddress: null }), "S")
    expect(html).toContain("İade etiketi")
    expect(html).not.toContain("Müşteri")
  })
})
