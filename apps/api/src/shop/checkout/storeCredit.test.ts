import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness, paidEvent, signedIn, WEBHOOK_SECRET } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

let ledgerSeq = 0

function customerId(h: Harness, email: string): number {
  return h.one<number>("SELECT id FROM customers WHERE email = ?", email)
}

function grant(h: Harness, email: string, amount: number, currency = "USD") {
  const channelId = h.one<number>("SELECT id FROM channels LIMIT 1")
  h.run(
    `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
       reason, created_at) VALUES (?, ?, ?, ?, ?, 'Test credit', ?)`,
    `scr_test_${++ledgerSeq}`,
    channelId,
    customerId(h, email),
    amount,
    currency,
    h.clock.now,
  )
}

describe("checkout store credit", () => {
  it("applies partial credit, records the order line and spends the ledger once", async () => {
    const h = await commerceHarness(closers)
    const c = await signedIn(h, "partial@example.com")
    grant(h, "partial@example.com", 400)
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", useStoreCredit: true },
      { "idempotency-key": "credit-partial-0001" },
    )
    expect(r.status).toBe(200)
    expect(r.json.next).toEqual({ kind: "placed" })
    const order = h.sqlite.write
      .prepare("SELECT id, number, total_gross, discount_total FROM orders")
      .get() as { id: number; number: string; total_gross: number; discount_total: number }
    expect(order).toMatchObject({ total_gross: 600, discount_total: 400 })
    expect(
      h.sqlite.write
        .prepare("SELECT source, amount, target, description FROM order_adjustments")
        .all(),
    ).toEqual([{ source: "manual", amount: 400, target: "order", description: "Store credit" }])
    expect(
      h.sqlite.write
        .prepare(
          "SELECT amount, currency, reason, order_id, customer_id FROM store_credit_entries WHERE order_id IS NOT NULL",
        )
        .all(),
    ).toEqual([
      {
        amount: -400,
        currency: "USD",
        reason: `Order ${order.number}`,
        order_id: order.id,
        customer_id: customerId(h, "partial@example.com"),
      },
    ])
    expect(h.one<number>("SELECT coalesce(sum(amount), 0) FROM store_credit_entries")).toBe(0)
  })

  it("places an order fully covered by credit without a payment", async () => {
    const h = await commerceHarness(closers)
    const c = await signedIn(h, "full@example.com")
    grant(h, "full@example.com", 1500)
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "card", useStoreCredit: true },
      { "idempotency-key": "credit-full-0001" },
    )
    expect(r.status).toBe(200)
    expect(r.json.next).toEqual({ kind: "placed" })
    const order = h.sqlite.write
      .prepare("SELECT id, number, total_gross, discount_total, payment_status FROM orders")
      .get() as {
      id: number
      number: string
      total_gross: number
      discount_total: number
      payment_status: string
    }
    expect(order).toMatchObject({
      total_gross: 0,
      discount_total: 1000,
      payment_status: "awaiting",
    })
    expect(h.one<number>("SELECT count(*) FROM payments")).toBe(0)
    expect(h.one<number>("SELECT coalesce(sum(amount), 0) FROM store_credit_entries")).toBe(500)
    expect(
      h.one<string>("SELECT reason FROM store_credit_entries WHERE order_id = ?", order.id),
    ).toBe(`Order ${order.number}`)
  })

  it("fails the reservation if the balance drops before a paid settlement", async () => {
    const h = await commerceHarness(closers)
    const c = await signedIn(h, "race@example.com")
    grant(h, "race@example.com", 400)
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "card", useStoreCredit: true },
      { "idempotency-key": "credit-race-0001" },
    )
    expect(r.json.next).toMatchObject({ kind: "redirect" })
    const channelId = h.one<number>("SELECT id FROM channels LIMIT 1")
    h.run(
      `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
         reason, created_at) VALUES (?, ?, ?, -400, 'USD', 'Other spend', ?)`,
      `scr_test_${++ledgerSeq}`,
      channelId,
      customerId(h, "race@example.com"),
      h.clock.now,
    )
    const hook = await h.webhook(
      "card",
      await h.fake.request(paidEvent(r.json.reservation, 600), WEBHOOK_SECRET),
    )
    expect(hook.status).toBe(409)
    expect(await hook.json()).toMatchObject({ code: "CONFLICT" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
    expect(
      h.one<number>("SELECT count(*) FROM store_credit_entries WHERE order_id IS NOT NULL"),
    ).toBe(0)
    expect(h.one<string>("SELECT status FROM checkout_reservations")).toBe("failed")
  })

  it("refuses store credit for guests", async () => {
    const h = await commerceHarness(closers)
    const guest = h.client()
    await guest.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await guest.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", email: "guest-credit@example.com", useStoreCredit: true },
      { "idempotency-key": "credit-guest-0001" },
    )
    expect(r.status).toBe(400)
    expect(r.json).toMatchObject({ code: "INVALID_INPUT" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
    expect(h.one<number>("SELECT count(*) FROM store_credit_entries")).toBe(0)
  })

  it("writes one ledger entry for repeated settlement triggers", async () => {
    const h = await commerceHarness(closers)
    const c = await signedIn(h, "once@example.com")
    grant(h, "once@example.com", 400)
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "card", useStoreCredit: true },
      { "idempotency-key": "credit-once-0001" },
    )
    const event = await h.fake.request(paidEvent(r.json.reservation, 600), WEBHOOK_SECRET)
    expect((await h.webhook("card", event)).status).toBe(200)
    expect((await h.webhook("card", event)).status).toBe(200)
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(1)
    expect(
      h.one<number>("SELECT count(*) FROM store_credit_entries WHERE order_id IS NOT NULL"),
    ).toBe(1)
  })

  it("exposes only the signed-in customer's own balance", async () => {
    const h = await commerceHarness(closers)
    const jane = await signedIn(h, "credit-jane@example.com")
    const bob = await signedIn(h, "credit-bob@example.com")
    grant(h, "credit-jane@example.com", 700)
    expect((await jane.call("shop/account/credit/get", { currency: "USD" })).json).toEqual({
      balance: 700,
      currency: "USD",
    })
    expect((await bob.call("shop/account/credit/get", { currency: "USD" })).json).toEqual({
      balance: 0,
      currency: "USD",
    })
    expect((await h.client().call("shop/account/credit/get", { currency: "USD" })).status).toBe(401)
  })
})
