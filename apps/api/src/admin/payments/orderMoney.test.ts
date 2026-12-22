import { afterEach, describe, expect, it } from "vitest"
import {
  admin,
  commerceHarness,
  paidEvent,
  signedIn,
  WEBHOOK_SECRET,
} from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** An order of `quantity` × 1000, 400 of it paid with store credit when `credit` is set. */
async function placed(paymentMethod: string, options: { credit?: boolean } = {}) {
  const h = await commerceHarness(closers)
  const c = await signedIn(h, "buyer@example.com")
  if (options.credit) {
    h.run(
      `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
         reason, created_at) VALUES ('scr_test_1', 1, (SELECT id FROM customers), 400, 'USD', 'Gift', ?)`,
      h.clock.now,
    )
  }
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const r = await c.call(
    "shop/checkout/reserve",
    { paymentMethod, useStoreCredit: options.credit === true },
    { "idempotency-key": "order-money-0001" },
  )
  expect(r.status).toBe(200)
  const a = await admin(h)
  const order = () => h.one<string>("SELECT public_id FROM orders")
  const view = async () => {
    const res = await a.call("admin/orders/get", { id: order() })
    return res.json.order as {
      paymentStatus: string
      payableByHand: number | null
      storeCredit: { used: number; returned: number } | null
    }
  }
  return { h, a, order, view, reservation: r.json.reservation as string }
}

describe("admin payments: money outside a provider", () => {
  it("records cash on delivery once, as a refundable settled payment", async () => {
    const s = await placed("cod")
    expect(await s.view()).toMatchObject({ paymentStatus: "awaiting", payableByHand: 1000 })
    const [one, two] = await Promise.all([
      s.a.call("admin/payments/markPaid", { order: s.order() }),
      s.a.call("admin/payments/markPaid", { order: s.order() }),
    ])
    expect([one.status, two.status].sort()).toEqual([200, 409])
    expect(s.h.one<number>("SELECT count(*) FROM payments")).toBe(1)
    expect(await s.view()).toMatchObject({ paymentStatus: "paid", payableByHand: null })
    expect(
      s.h.one<number>("SELECT count(*) FROM audit_log WHERE action = 'payments:mark_paid'"),
    ).toBe(1)
    const refund = await s.a.call("admin/payments/refund", {
      id: s.h.one<string>("SELECT public_id FROM payments"),
      amount: 1000,
      idempotencyKey: "cash-refund-1",
    })
    expect(refund.json.state).toBe("settled")
    expect((await s.view()).paymentStatus).toBe("refunded")
  })

  it("refuses a cancelled order, a provider's order and an anonymous caller", async () => {
    const cod = await placed("cod")
    expect(
      (await cod.h.client().call("admin/payments/markPaid", { order: cod.order() })).status,
    ).toBe(401)
    await cod.a.call("admin/orders/cancel", { id: cod.order() })
    expect((await cod.a.call("admin/payments/markPaid", { order: cod.order() })).status).toBe(409)
    expect((await cod.view()).payableByHand).toBeNull()

    const card = await placed("card")
    await card.h.webhook(
      "card",
      await card.h.fake.request(paidEvent(card.reservation, 1000), WEBHOOK_SECRET),
    )
    card.h.run("UPDATE orders SET total_gross = 1500")
    expect((await card.view()).payableByHand).toBeNull()
    expect((await card.a.call("admin/payments/markPaid", { order: card.order() })).status).toBe(409)
  })

  it("answers not found for an order of another channel and writes nothing", async () => {
    const s = await placed("cod", { credit: true })
    s.h.run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, default_lang, langs,
         created_at, updated_at) VALUES ('chn_b', 'b', 'USD', '["USD"]', 'en', '["en"]', 1, 1)`,
    )
    s.h.run("UPDATE orders SET channel_id = (SELECT id FROM channels WHERE code = 'b')")
    const paid = await s.a.call("admin/payments/markPaid", { order: s.order() })
    const credit = await s.a.call("admin/payments/refundCredit", {
      order: s.order(),
      amount: 100,
      idempotencyKey: "other-channel-1",
    })
    expect([paid.status, credit.status]).toEqual([404, 404])
    expect(s.h.one<number>("SELECT count(*) FROM payments")).toBe(0)
    expect(s.h.one<number>("SELECT sum(amount) FROM store_credit_entries")).toBe(0)
  })

  it("returns spent store credit in parts, never more than was spent, once per key", async () => {
    const s = await placed("cod", { credit: true })
    expect(await s.view()).toMatchObject({
      payableByHand: 600,
      storeCredit: { used: 400, returned: 0 },
    })
    const refund = (amount: number, idempotencyKey: string) =>
      s.a.call("admin/payments/refundCredit", { order: s.order(), amount, idempotencyKey })
    expect((await refund(150, "credit-key-1")).json).toEqual({ returned: 150 })
    expect((await refund(150, "credit-key-1")).json).toEqual({ returned: 150 })
    expect((await refund(151, "credit-key-1")).status).toBe(409)
    expect((await refund(251, "credit-key-2")).status).toBe(409)
    expect((await refund(250, "credit-key-2")).status).toBe(200)
    expect((await s.view()).storeCredit).toEqual({ used: 400, returned: 400 })
    expect(s.h.one<number>("SELECT sum(amount) FROM store_credit_entries")).toBe(400)
  })
})
