import { describeOnTargets } from "@openmers/test-utils"
import { expect, it, vi } from "vitest"
import type { PaymentHandler } from "../../payments/port/paymentHandler"
import { NOW, stockSeed as setup } from "../edit/__testing__/stockSeed"
import { cancelOrder } from "./cancelOrder"

const failCredit = vi.hoisted(() => ({ count: 0 }))

vi.mock("../../storeCredit/restore", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../storeCredit/restore")>()
  return {
    ...real,
    restoreOrderCredit: async (...args: Parameters<typeof real.restoreOrderCredit>) => {
      if (failCredit.count > 0) {
        failCredit.count--
        throw new Error("credit store down")
      }
      return real.restoreOrderCredit(...args)
    },
  }
})

async function seed(getDb: Parameters<typeof setup>[0]) {
  const s = await setup(getDb)
  s.run(
    `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
     VALUES (1, 'adm_resume', 'Admin', 'admin-resume@example.com', 'active', ?, ?)`,
    NOW,
    NOW,
  )
  const customerId = Number(s.one("SELECT id FROM customers WHERE public_id = 'cus_st'"))
  const channelId = Number(s.one("SELECT channel_id FROM orders WHERE id = ?", s.order))
  s.run(
    `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
       reason, order_id, created_at) VALUES ('scr_spend', ?, ?, -400, 'USD', 'Order 2026-1', ?, ?)`,
    channelId,
    customerId,
    s.order,
    NOW,
  )
  s.run(
    `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
       created_at, updated_at) VALUES ('pay_a', ?, ?, 1000, 'USD', 'settled', ?, ?)`,
    s.order,
    s.payment,
    NOW,
    NOW,
  )
  const refund = vi.fn(async () => ({ ok: true as const }))
  const method = { handler: { refund } as unknown as PaymentHandler, args: {} }
  const cancel = (now: number) =>
    cancelOrder({ ...s.ctx, now }, { orderPublicId: "ord_st", methodOf: () => method })
  const counts = () => ({
    credit: s.one("SELECT count(*) FROM store_credit_entries WHERE amount > 0"),
    refunds: s.one("SELECT count(*) FROM refunds"),
    refunded: s.one("SELECT refunded_amount FROM payments WHERE public_id = 'pay_a'"),
    events: s.one("SELECT count(*) FROM order_events WHERE to_state = 'cancelled'"),
    outbox: s.one("SELECT count(*) FROM outbox WHERE event = 'order.cancelled'"),
  })
  return { s, refund, cancel, counts }
}

describeOnTargets("cancelOrder resume", (getDb) => {
  it("refunds despite a credit failure, surfaces it, and a retry restores the credit once", async () => {
    const { s, refund, cancel, counts } = await seed(getDb)
    failCredit.count = 1
    await expect(cancel(NOW + 5)).rejects.toThrow("credit store down")
    expect(s.one("SELECT state FROM orders")).toBe("cancelled")
    expect(counts()).toEqual({ credit: 0, refunds: 1, refunded: 1000, events: 1, outbox: 1 })

    const retry = await cancel(NOW + 6)
    expect(retry).toEqual({ cancelled: true, refunds: [], failedRefunds: [], failedReleases: [] })
    expect(counts()).toEqual({ credit: 1, refunds: 1, refunded: 1000, events: 1, outbox: 1 })
    await expect(cancel(NOW + 7)).rejects.toThrow("order is not open")
    expect(refund).toHaveBeenCalledTimes(1)
  })

  it("finishes refunds a crashed cancel never started, then refuses a second retry", async () => {
    const { s, refund, cancel, counts } = await seed(getDb)
    // the state change committed, then the process died before credit and refunds
    s.run("UPDATE orders SET state = 'cancelled'")
    const first = await cancel(NOW + 5)
    expect(first.refunds.map((r) => r.state)).toEqual(["settled"])
    expect(counts()).toEqual({ credit: 1, refunds: 1, refunded: 1000, events: 0, outbox: 0 })

    // nothing left to resume: refused like any repeated cancel
    await expect(cancel(NOW + 6)).rejects.toThrow("order is not open")
    expect(counts()).toEqual({ credit: 1, refunds: 1, refunded: 1000, events: 0, outbox: 0 })
    expect(refund).toHaveBeenCalledTimes(1)
  })

  it("never resumes a customer cancel", async () => {
    const { s, refund } = await seed(getDb)
    s.run("UPDATE orders SET state = 'cancelled'")
    const customerId = Number(s.one("SELECT id FROM customers WHERE public_id = 'cus_st'"))
    await expect(
      cancelOrder(
        { ...s.ctx, now: NOW + 5 },
        { orderPublicId: "ord_st", customerId, methodOf: () => undefined },
      ),
    ).rejects.toThrow("order is not open")
    expect(s.one("SELECT count(*) FROM store_credit_entries WHERE amount > 0")).toBe(0)
    expect(refund).not.toHaveBeenCalled()
  })

  it("still refuses other terminal states", async () => {
    const { s, cancel } = await seed(getDb)
    s.run("UPDATE orders SET state = 'completed'")
    await expect(cancel(NOW + 5)).rejects.toThrow("order is not open")
  })
})
