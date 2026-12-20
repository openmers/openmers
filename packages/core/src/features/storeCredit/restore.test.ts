import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { cancelOrder } from "../orders/cancel/cancelOrder"
import { NOW, stockSeed as setup } from "../orders/edit/__testing__/stockSeed"
import type { PaymentHandler } from "../payments/port/paymentHandler"
import { markManualRefund } from "../payments/refunds/markManualRefund"
import { getBalance } from "./read"
import { restoreOrderCredit } from "./restore"

function ensureAdmin(s: Awaited<ReturnType<typeof setup>>) {
  s.run(
    `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
     VALUES (1, 'adm_restore', 'Admin', 'admin-restore@example.com', 'active', ?, ?)`,
    NOW,
    NOW,
  )
}

function seedCredit(
  s: Awaited<ReturnType<typeof setup>>,
  customerId: number,
  orderId: number,
  channelId: number,
  grant: number,
  spend: number,
) {
  s.run(
    `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
       reason, order_id, created_at) VALUES ('scr_grant', ?, ?, ?, 'USD', 'Goodwill', NULL, ?)`,
    channelId,
    customerId,
    grant,
    NOW,
  )
  if (spend > 0) {
    s.run(
      `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
         reason, order_id, created_at) VALUES ('scr_spend', ?, ?, ?, 'USD', 'Order 2026-1', ?, ?)`,
      channelId,
      customerId,
      -spend,
      orderId,
      NOW,
    )
  }
}

describeOnTargets("store credit restore", (getDb) => {
  it("cancel restores the full credit spent once", async () => {
    const s = await setup(getDb)
    ensureAdmin(s)
    const customerId = Number(s.one("SELECT id FROM customers WHERE public_id = 'cus_st'"))
    const channelId = Number(s.one("SELECT channel_id FROM orders WHERE id = ?", s.order))
    seedCredit(s, customerId, s.order, channelId, 1000, 400)
    const second = await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => undefined },
    )
    expect(second.cancelled).toBe(true)
    expect(await getBalance(s.ctx.platform, customerId, "USD")).toBe(1000)
    await cancelOrder(
      { ...s.ctx, now: NOW + 6 },
      { orderPublicId: "ord_st", methodOf: () => undefined },
    ).catch(() => undefined)
    const count = Number(
      s.one("SELECT count(*) FROM store_credit_entries WHERE order_id = ? AND amount > 0", s.order),
    )
    expect(count).toBe(1)
    expect(s.one("SELECT count(*) FROM audit_log WHERE action = 'customers:credit.adjust'")).toBe(1)
  })

  it("a payment refund never restores credit: the refund itself is the value paid back", async () => {
    const s = await setup(getDb)
    ensureAdmin(s)
    const customerId = Number(s.one("SELECT id FROM customers WHERE public_id = 'cus_st'"))
    const channelId = Number(s.one("SELECT channel_id FROM orders WHERE id = ?", s.order))
    seedCredit(s, customerId, s.order, channelId, 1000, 500)
    s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         created_at, updated_at) VALUES ('pay_st', ?, ?, 1000, 'USD', 'settled', ?, ?)`,
      s.order,
      s.payment,
      NOW,
      NOW,
    )
    const refund = (amount: number, idempotencyKey: string, now: number) =>
      markManualRefund(
        { platform: s.ctx.platform, now },
        { paymentPublicId: "pay_st", amount, idempotencyKey },
      )
    // card first: 700 back on the card is 700 of value, so the 500 credit stays spent
    await refund(700, "refund-1", NOW + 5)
    expect(await getBalance(s.ctx.platform, customerId, "USD")).toBe(500)
    await refund(300, "refund-2", NOW + 6)
    expect(await getBalance(s.ctx.platform, customerId, "USD")).toBe(500)
  })

  it("cancel refunds the card and restores the credit spent exactly once", async () => {
    const s = await setup(getDb)
    ensureAdmin(s)
    const customerId = Number(s.one("SELECT id FROM customers WHERE public_id = 'cus_st'"))
    const channelId = Number(s.one("SELECT channel_id FROM orders WHERE id = ?", s.order))
    seedCredit(s, customerId, s.order, channelId, 1000, 500)
    s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         created_at, updated_at) VALUES ('pay_st', ?, ?, 1000, 'USD', 'settled', ?, ?)`,
      s.order,
      s.payment,
      NOW,
      NOW,
    )
    const handler = { refund: async () => ({ ok: true as const }) } as unknown as PaymentHandler
    const result = await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => ({ handler, args: {} }) },
    )
    expect(result.refunds.map((r) => r.state)).toEqual(["settled"])
    expect(s.one("SELECT refunded_amount FROM payments WHERE public_id = 'pay_st'")).toBe(1000)
    expect(await getBalance(s.ctx.platform, customerId, "USD")).toBe(1000)
  })

  it("each distinct refund restores up to its amount; a replayed refund is a no-op", async () => {
    const s = await setup(getDb)
    const customerId = Number(s.one("SELECT id FROM customers WHERE public_id = 'cus_st'"))
    const channelId = Number(s.one("SELECT channel_id FROM orders WHERE id = ?", s.order))
    seedCredit(s, customerId, s.order, channelId, 1000, 500)
    const restore = (refundPublicId: string, cap: number) =>
      restoreOrderCredit(s.ctx.platform, {
        orderId: s.order,
        reason: "Order refunded",
        refundPublicId,
        cap,
        now: NOW + 5,
      })
    expect((await restore("ref_AAAAAAAAAA", 200)).restored).toBe(200)
    expect((await restore("ref_AAAAAAAAAA", 200)).restored).toBe(0)
    expect((await restore("ref_BBBBBBBBBB", 100)).restored).toBe(100)
    expect((await restore("ref_CCCCCCCCCC", 900)).restored).toBe(200)
    expect(await getBalance(s.ctx.platform, customerId, "USD")).toBe(1000)
  })

  it("audits the ledger balance after the write when another entry lands first", async () => {
    const s = await setup(getDb)
    const customerId = Number(s.one("SELECT id FROM customers WHERE public_id = 'cus_st'"))
    const channelId = Number(s.one("SELECT channel_id FROM orders WHERE id = ?", s.order))
    seedCredit(s, customerId, s.order, channelId, 1000, 500)
    const platform = s.ctx.platform
    const racing: typeof platform = {
      ...platform,
      atomic: async (statements) => {
        // a concurrent grant between the restore's read and its write
        s.run(
          `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
             reason, created_at) VALUES ('scr_race', ?, ?, 300, 'USD', 'Goodwill', ?)`,
          channelId,
          customerId,
          NOW,
        )
        return platform.atomic(statements)
      },
    }
    const result = await restoreOrderCredit(racing, {
      orderId: s.order,
      reason: "Order refunded",
      refundPublicId: "ref_RACERACE01",
      cap: 200,
      now: NOW + 5,
    })
    expect(result.restored).toBe(200)
    const after = JSON.parse(
      String(s.one("SELECT after FROM audit_log WHERE action = 'customers:credit.adjust'")),
    )
    expect(after.balance).toBe(await getBalance(platform, customerId, "USD"))
    expect(after.balance).toBe(1000)
  })

  it("order without credit is unaffected by cancel", async () => {
    const s = await setup(getDb)
    const result = await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => undefined },
    )
    expect(result.cancelled).toBe(true)
    expect(s.one("SELECT count(*) FROM store_credit_entries")).toBe(0)
  })
})
