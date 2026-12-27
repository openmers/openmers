import { describe, expect, it } from "vitest"
import type { OrderLineView, OrderView } from "../orders"
import { buildDocument } from "./buildDocument"
import { collectPicks } from "./pickList/collectPicks"

const line = (over: Partial<OrderLineView> = {}): OrderLineView => ({
  publicId: "orl_0000000001",
  name: "Pen",
  sku: "PEN-1",
  quantity: 2,
  returnableQuantity: 0,
  shippableQuantity: 0,
  unitPriceNet: 500,
  unitPriceGross: 600,
  personalization: null,
  labels: {},
  contents: [],
  warehouses: [],
  ...over,
})

const order = (over: Partial<OrderView> = {}): OrderView => ({
  publicId: "ord_0000000001",
  number: "2025-000001",
  state: "placed",
  paymentStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  currency: "USD",
  subtotalNet: 1000,
  taxTotal: 200,
  totalGross: 1250,
  discountTotal: 0,
  shippingTotal: 50,
  paymentFee: 0,
  tip: 0,
  stockException: false,
  hasPersonalization: false,
  tags: [],
  paymentTermsDays: null,
  placedAt: Date.UTC(2025, 0, 2),
  lang: "en",
  shippingAddress: null,
  lines: [line()],
  payments: [],
  fulfillments: [],
  ...over,
})

/** The templates are written over several lines. */
const tight = (html: string) => html.replace(/>\s+</g, "><")

describe("buildDocument", () => {
  it("escapes injection in names, addresses and SKUs", () => {
    const malicious = order({
      number: "2025-000001",
      lines: [line({ name: "<script>alert(1)</script>", sku: '"><b>x' })],
      shippingAddress: { firstName: "<img src=x onerror=alert(1)>", city: "A & B" },
    })
    for (const kind of ["order_summary", "packing_slip", "delivery_note"] as const) {
      const { html } = buildDocument({ kind, order: malicious, channelName: "Shop" })
      expect(html).not.toContain("<script>")
      expect(html).not.toContain("<img")
      expect(html).not.toContain("<b>x")
      expect(html).toContain("&lt;script&gt;")
      expect(html).toContain("A &amp; B")
    }
  })

  it("escapes personalization fields as label: value", () => {
    const { html } = buildDocument({
      kind: "packing_slip",
      order: order({ lines: [line({ personalization: { Note: "<b>hi</b>" } })] }),
      channelName: "Shop",
    })
    expect(html).toContain("Note: &lt;b&gt;hi&lt;/b&gt;")
  })

  it("a packing slip prints no prices and is not titled a waybill", () => {
    const { html } = buildDocument({ kind: "packing_slip", order: order(), channelName: "Shop" })
    expect(html).not.toContain("$")
    expect(html).not.toContain("Unit price")
    expect(html).not.toMatch(/waybill|irsaliye/i)
    expect(html).toContain("Packing slip")
  })

  it("an order summary prints money and totals; a delivery note has a signature block", () => {
    const summary = buildDocument({ kind: "order_summary", order: order(), channelName: "Shop" })
    expect(summary.html).toContain("$12.50")
    expect(summary.html).toContain("Total")
    expect(summary.html).not.toContain("Payment fee")
    const withFee = order({ shippingTotal: 700, paymentFee: 200 })
    const paid = buildDocument({ kind: "order_summary", order: withFee, channelName: "Shop" })
    expect(tight(paid.html)).toContain(
      "<dt>Shipping</dt><dd>$5.00</dd><dt>Payment fee</dt><dd>$2.00</dd>",
    )
    const note = buildDocument({ kind: "delivery_note", order: order(), channelName: "Shop" })
    expect(note.html).toContain("Delivery note")
    expect(note.html).toContain("Signature")
    expect(note.html).toContain("Delivery date")
  })

  it("uses the order language and falls back to English", async () => {
    const tr = buildDocument({
      kind: "order_summary",
      order: order({ lang: "tr" }),
      channelName: "Shop",
    })
    expect(tr.html).toContain("Sipariş özeti")
    const other = buildDocument({
      kind: "order_summary",
      order: order({ lang: "de" }),
      channelName: "Shop",
    })
    expect(other.html).toContain("Order summary")
  })

  it("closes every div it opens", () => {
    for (const kind of ["order_summary", "packing_slip", "delivery_note"] as const) {
      const { html } = buildDocument({ kind, order: order(), channelName: "Shop" })
      expect(html.match(/<div/g)?.length).toBe(html.match(/<\/div>/g)?.length)
    }
  })

  it("prints the escaped store logo and address; empty store settings change nothing", () => {
    const store = { address: "1 <b>Main</b> St\nLondon", logoUrl: 'https://cdn.test/l.png"><x' }
    for (const kind of ["order_summary", "packing_slip", "delivery_note"] as const) {
      const plain = buildDocument({ kind, order: order(), channelName: "Shop" }).html
      const empty = { address: " ", logoUrl: null }
      expect(buildDocument({ kind, order: order(), channelName: "Shop", store: empty }).html).toBe(
        plain,
      )
      const { html } = buildDocument({ kind, order: order(), channelName: "Shop", store })
      expect(html).toContain(
        '<img src="https://cdn.test/l.png&quot;&gt;&lt;x" alt="Shop" height="48">',
      )
      expect(tight(html)).toContain(
        "<div>1 &lt;b&gt;Main&lt;/b&gt; St</div><div>London</div></div></header>",
      )
      expect(html).not.toMatch(/<b>|<x/)
      expect(html.match(/<div/g)?.length).toBe(html.match(/<\/div>/g)?.length)
    }
  })

  it("prints the order date in the channel time zone", () => {
    const placed = order({ placedAt: Date.UTC(2026, 0, 1, 21, 30) })
    for (const kind of ["order_summary", "packing_slip", "delivery_note"] as const) {
      const { html } = buildDocument({
        kind,
        order: placed,
        channelName: "Shop",
        timezone: "Europe/Istanbul",
      })
      expect(html).toContain("2026-01-02")
      expect(html).not.toContain("2026-01-01")
    }
    expect(
      buildDocument({ kind: "packing_slip", order: placed, channelName: "Shop" }).html,
    ).toContain("2026-01-01")
  })

  it("names the file from the kind and order number", () => {
    expect(
      buildDocument({ kind: "delivery_note", order: order(), channelName: "S" }).filename,
    ).toBe("delivery-note-2025-000001.html")
  })
})

describe("collectPicks", () => {
  const picks = (...orders: OrderView[]) =>
    collectPicks(
      orders,
      new Map([
        ["orl_a", "B-2"],
        ["orl_b", "B-2"],
        ["orl_c", "A-10"],
      ]),
      new Map(),
      "en",
    )

  it("sums the same goods of several orders and follows the shelves", () => {
    const pen = (publicId: string, shippableQuantity: number) =>
      line({ publicId, shippableQuantity })
    const cup = line({ publicId: "orl_c", name: "Cup", sku: "CUP", shippableQuantity: 1 })
    const loose = line({ publicId: "orl_d", name: "A card", sku: "CARD", shippableQuantity: 1 })
    const rows = picks(
      order({ number: "1", lines: [loose, pen("orl_a", 2)] }),
      order({ number: "2", lines: [pen("orl_b", 3), cup] }),
    )
    expect(rows.map((row) => [row.shelf, row.name, row.quantity, row.orders])).toEqual([
      ["A-10", "Cup", 1, ["2"]],
      ["B-2", "Pen", 5, ["1", "2"]],
      ["", "A card", 1, ["1"]],
    ])
  })

  it("leaves out what is shipped and keeps personalized pieces apart", () => {
    const rows = picks(
      order({
        lines: [
          line({ shippableQuantity: 0 }),
          line({ shippableQuantity: 1, personalization: { Name: "Ada" } }),
          line({ shippableQuantity: 1 }),
        ],
      }),
    )
    expect(rows.map((row) => [row.quantity, row.personalization.length])).toEqual([
      [1, 1],
      [1, 0],
    ])
  })
})
