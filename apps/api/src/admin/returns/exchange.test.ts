import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, type Harness, NOW } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const address = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }

/** A delivered order of two, placed by hand, with a return of one of them. */
async function returned(h: Harness) {
  const a = await admin(h)
  const customer = (await a.call("admin/customers/create", { email: "buyer@example.com" })).json.id
  const made = await a.call("admin/draftOrders/create", {
    customer,
    lines: [{ variant: h.variant, quantity: 2 }],
    shippingAddress: address,
  })
  const draft = (await a.call("admin/draftOrders/get", { id: made.json.id })).json
  const placed = await a.call("admin/draftOrders/complete", {
    id: draft.id,
    version: draft.version,
    paymentMethod: "cod",
  })
  expect(placed.status).toBe(200)
  const order = h.one<number>("SELECT id FROM orders")
  h.run("UPDATE order_lines SET location_id = (SELECT id FROM stock_locations LIMIT 1)")
  const shipped = h.run(
    `INSERT INTO fulfillments (public_id, order_id, location_id, kind, state, handler_code,
       delivered_at, created_at, updated_at) VALUES ('ful_x', ?, (SELECT id FROM stock_locations
       LIMIT 1), 'physical', 'delivered', 'manual', ?, ?, ?)`,
    order,
    NOW,
    NOW,
    NOW,
  )
  h.run(
    "INSERT INTO fulfillment_lines (fulfillment_id, order_line_id, quantity) SELECT ?, id, 2 FROM order_lines",
    shipped,
  )
  const back = await a.call("admin/returns/create", {
    orderId: h.one<string>("SELECT public_id FROM orders"),
    lines: [{ orderLineId: h.one<string>("SELECT public_id FROM order_lines"), quantity: 1 }],
    kind: "other",
    autoApprove: true,
  })
  expect(back.status).toBe(200)
  return { a, id: back.json.id as string }
}

const refunds = (h: Harness) =>
  h.one<number>("SELECT count(*) FROM outbox WHERE event = 'return.refund_requested'")

describe("a replacement instead of a refund", () => {
  it("sends the returned goods again for free and refunds nothing", async () => {
    const h = await commerceHarness(closers)
    const { a, id } = await returned(h)
    const started = await a.call("admin/returns/exchange", { id })
    expect(started.status).toBe(200)
    expect((await a.call("admin/returns/exchange", { id })).status).toBe(409)
    expect(h.one<number>("SELECT count(*) FROM draft_orders")).toBe(2)

    const draft = (await a.call("admin/draftOrders/get", { id: started.json.draft })).json
    expect(draft).toMatchObject({
      lines: [{ variant: h.variant, quantity: 1, unitPrice: 0 }],
      totals: { gross: 0 },
      missing: null,
      exchangeOf: { id: h.one<string>("SELECT public_id FROM orders") },
    })
    expect((await a.call("admin/returns/receive", { id })).status).toBe(200)
    expect(refunds(h)).toBe(0)
    // the goods are here and nothing was paid back: the replacement is still owed
    const ref = { id: draft.id, version: draft.version }
    expect((await a.call("admin/draftOrders/delete", ref)).status).toBe(409)

    const placed = await a.call("admin/draftOrders/complete", { ...ref, paymentMethod: "cod" })
    expect(placed.status).toBe(200)
    expect(placed.json.totals.gross).toBe(0)
    // nothing to pay, so it can be shipped with any payment method
    expect(h.one<string>("SELECT payment_status FROM orders ORDER BY id DESC LIMIT 1")).toBe("paid")
    const seen = (await a.call("admin/returns/get", { id })).json
    expect(seen.manualRefund).toBeNull()
    expect(seen.return.exchange).toMatchObject({ draft: draft.id, order: expect.any(String) })
  })

  it("refunds again once the draft is deleted before the goods arrive", async () => {
    const h = await commerceHarness(closers)
    const { a, id } = await returned(h)
    const { draft } = (await a.call("admin/returns/exchange", { id })).json
    expect((await a.call("admin/draftOrders/delete", { id: draft, version: 0 })).status).toBe(200)
    expect((await a.call("admin/returns/get", { id })).json.return.exchange).toBeNull()
    expect((await a.call("admin/returns/receive", { id })).status).toBe(200)
    expect(refunds(h)).toBe(1)
    expect((await a.call("admin/returns/exchange", { id })).status).toBe(409)
  })
})
