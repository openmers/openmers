import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, paidEvent, WEBHOOK_SECRET } from "../../shop/checkout/testHarness"

const ACTION = "payment:method_mismatch"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("payment method mismatch warnings", () => {
  it("lists a refused capture without an order, then shows it on the order", async () => {
    const h = await commerceHarness(closers)
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "bank", email: "mismatch@example.com" },
      { "idempotency-key": "mismatch-key-0001" },
    )
    const reservation = r.json.reservation as string
    const sent = await h.webhook(
      "card",
      await h.fake.request(paidEvent(reservation, 1000), WEBHOOK_SECRET),
    )
    expect(sent.status).toBe(409)

    const a = await admin(h)
    const warning = expect.objectContaining({
      reservation,
      event: "capture",
      method: "card",
      reservationMethod: "bank",
      amount: 1000,
    })
    const pending = await a.call("admin/payments/methodMismatches")
    expect(pending.status).toBe(200)
    expect(pending.json.items).toEqual([warning])
    expect((await h.client().call("admin/payments/methodMismatches")).status).toBe(401)

    const settled = await a.call("admin/payments/confirmTransfer", { reservation })
    const order = await a.call("admin/orders/get", { id: settled.json.order })
    expect(order.json.paymentWarnings).toEqual([warning])
    expect((await a.call("admin/payments/methodMismatches")).json.items).toEqual([])
  })

  it("audits a capture of the wrong amount once and lists it", async () => {
    const h = await commerceHarness(closers)
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "card", email: "amount@example.com" },
      { "idempotency-key": "amount-key-0001" },
    )
    const reservation = r.json.reservation as string
    for (let i = 0; i < 2; i++) {
      const sent = await h.webhook(
        "card",
        await h.fake.request(paidEvent(reservation, 999), WEBHOOK_SECRET),
      )
      expect(sent.status).toBe(409)
    }
    expect(h.one<number>(`SELECT count(*) FROM audit_log WHERE action = ?`, ACTION)).toBe(1)
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)

    const listed = await (await admin(h)).call("admin/payments/methodMismatches")
    expect(listed.json.items).toEqual([
      expect.objectContaining({
        reservation,
        event: "capture",
        method: "card",
        reservationMethod: "card",
        reason: "amount",
        amount: 999,
        currency: "USD",
        expectedAmount: 1000,
        expectedCurrency: "USD",
      }),
    ])
  })

  it("an order without a mismatch carries no warning", async () => {
    const h = await commerceHarness(closers)
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "bank", email: "clean@example.com" },
      { "idempotency-key": "clean-key-0001" },
    )
    const a = await admin(h)
    const settled = await a.call("admin/payments/confirmTransfer", {
      reservation: r.json.reservation,
    })
    const order = await a.call("admin/orders/get", { id: settled.json.order })
    expect(order.json.paymentWarnings).toEqual([])
  })
})
