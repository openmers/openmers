import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, HOST } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const address = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }

/** A cash-on-delivery order of two pens and a free item, made from a draft. */
async function setup() {
  const h = await commerceHarness(closers)
  const a = await admin(h)
  const customer = (await a.call("admin/customers/create", { email: "buyer@example.com" })).json.id
  const draft = await a.call("admin/draftOrders/create", {
    customer,
    lines: [
      { variant: h.variant, quantity: 2 },
      { name: "Engraving", physical: false, quantity: 1, unitPrice: 500 },
    ],
    shippingAddress: address,
  })
  const { version } = (await a.call("admin/draftOrders/get", { id: draft.json.id })).json
  const done = await a.call("admin/draftOrders/complete", {
    id: draft.json.id,
    version,
    paymentMethod: "cod",
  })
  expect(done.status).toBe(200)
  const id = h.one<string>("SELECT public_id FROM orders")
  return { h, a, id, customer }
}

describe("admin order hold, copy and customer link", () => {
  it("refuses shipments while the order is on hold", async () => {
    const { h, a, id } = await setup()
    h.run("UPDATE order_lines SET fulfillment_type = 'physical' WHERE name = 'Pen'")
    const listed = async (filter: object) =>
      (await a.call("admin/orders/list", filter)).json.items.length
    expect((await a.call("admin/orders/hold", { id, reason: " " })).status).toBe(400)
    expect((await a.call("admin/orders/hold", { id, reason: "Check address" })).status).toBe(200)
    expect((await a.call("admin/orders/hold", { id, reason: "Again" })).status).toBe(409)
    const held = (await a.call("admin/orders/get", { id })).json.order
    expect(held.hold).toMatchObject({ reason: "Check address" })
    expect([await listed({ toShip: true }), await listed({ onHold: true })]).toEqual([0, 1])

    const ship = () =>
      a.call("admin/fulfillments/create", {
        orderId: id,
        lines: [{ orderLineId: held.lines[0].id, quantity: 1 }],
      })
    expect((await ship()).status).toBe(409)
    expect(h.one("SELECT count(*) FROM fulfillments")).toBe(0)

    expect((await a.call("admin/orders/release", { id })).status).toBe(200)
    expect((await a.call("admin/orders/release", { id })).status).toBe(409)
    expect((await a.call("admin/orders/get", { id })).json.order.hold).toBeNull()
    expect([await listed({ toShip: true }), await listed({ onHold: true })]).toEqual([1, 0])
    expect((await ship()).status).toBe(200)
    expect(h.one("SELECT group_concat(kind) FROM order_events WHERE kind <> 'placed'")).toBe(
      "held,released",
    )
  })

  it("tells what happened to an order and who did it", async () => {
    const { h, a, id } = await setup()
    h.run("UPDATE order_lines SET fulfillment_type = 'physical' WHERE name = 'Pen'")
    h.run("UPDATE admin_users SET name = 'Ada'")
    const line = (await a.call("admin/orders/get", { id })).json.order.lines[0].id
    const steps: [string, object][] = [
      ["admin/orders/tags/add", { orderId: id, tag: "vip" }],
      ["admin/orders/notes/add", { orderId: id, body: "Call first" }],
      ["admin/orders/hold", { id, reason: "Check address" }],
      ["admin/orders/release", { id }],
      [
        "admin/fulfillments/create",
        { orderId: id, lines: [{ orderLineId: line, quantity: 2 }], trackingNumber: "T-1" },
      ],
      ["admin/payments/markPaid", { order: id }],
    ]
    for (const [path, input] of steps) {
      expect([path, (await a.call(path, input)).status]).toEqual([path, 200])
    }
    const parcel = (await a.call("admin/fulfillments/list", { orderId: id })).json.items[0].id
    const fix = { id: parcel, carrier: "UPS", trackingNumber: "T-1" }
    expect((await a.call("admin/fulfillments/updateTracking", fix)).status).toBe(200)
    const { items } = (await a.call("admin/orders/history", { id })).json
    const seen = Object.fromEntries(
      items.map((e: { kind: string; text: string | null; by: { name: string } | null }) => [
        e.kind,
        [e.text, e.by?.name ?? null],
      ]),
    )
    expect(seen).toEqual({
      placed: [null, null],
      created_by_hand: [null, "Ada"],
      tag_added: ["vip", "Ada"],
      note: ["Call first", "Ada"],
      held: ["Check address", "Ada"],
      released: [null, "Ada"],
      shipment_created: ["UPS T-1", "Ada"],
      shipment_tracking: ["UPS T-1", "Ada"],
      payment_received: [expect.any(String), "Ada"],
    })
    expect((await a.call("admin/orders/history", { id: "ord_none" })).status).toBe(404)
  })

  it("starts a draft from an order at today's prices", async () => {
    const { h, a, id, customer } = await setup()
    h.run("UPDATE prices SET amount = 1200")
    const made = await a.call("admin/draftOrders/fromOrder", { order: id })
    expect(made.status).toBe(200)
    const read = async (draft: string) =>
      (await a.call("admin/draftOrders/get", { id: draft })).json
    expect(await read(made.json.id)).toMatchObject({
      status: "open",
      customer: { id: customer },
      shippingAddress: address,
      lines: [
        { variant: h.variant, quantity: 2, unitPrice: 1200 },
        { variant: null, name: "Engraving", physical: false, unitPrice: 500 },
      ],
    })
    // no longer sold: the name and the price it had stay
    h.run("DELETE FROM variant_channels")
    const later = await a.call("admin/draftOrders/fromOrder", { order: id })
    expect((await read(later.json.id)).lines[0]).toMatchObject({
      variant: null,
      name: "Pen",
      quantity: 2,
      unitPrice: 1000,
    })
    expect((await a.call("admin/draftOrders/fromOrder", { order: "ord_none" })).status).toBe(404)
  })

  it("opens the order for whoever has the link", async () => {
    const { h, a, id } = await setup()
    const made = await a.call("admin/orders/customerLink", { id })
    expect(made.status).toBe(200)
    const url = new URL(made.json.url)
    expect([url.hostname, url.pathname]).toEqual([HOST, "/order"])
    const seen = await h
      .client()
      .call("shop/orders/guest", { token: url.searchParams.get("token") })
    expect(seen.status).toBe(200)
    expect(seen.json.order ?? seen.json).toMatchObject({ id })
    // the shopper is not told about holds
    expect(JSON.stringify(seen.json)).not.toContain("hold")
  })
})
