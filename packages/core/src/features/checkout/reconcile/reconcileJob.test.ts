import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { afterEach, expect, it, vi } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import type { PaymentHandler } from "../../payments/port/paymentHandler"
import { createRefund } from "../../payments/refunds/createRefund"
import type { PaymentMethod } from "../../payments/registry/paymentMethods"
import { reconcileJob } from "./reconcileJob"

const boom = async () => {
  throw new Error(`provider down ${"x".repeat(500)}`)
}

function setup(db: Database.Database) {
  const s = seed(db)
  const methodId = db.prepare("SELECT id FROM payment_methods").pluck().get() as number
  const channelId = db.prepare("SELECT id FROM channels").pluck().get() as number
  s.run("UPDATE orders SET total_gross = 4000 WHERE id = ?", s.order)
  s.run(
    `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
       provider_reference, created_at, updated_at)
     VALUES ('pay_1', ?, ?, 4000, 'USD', 'settled', 'ext_1', ?, ?)`,
    s.order,
    methodId,
    NOW,
    NOW,
  )
  const reservation = (publicId: string) =>
    s.run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot, payment_method_id,
         status, expires_at, created_at, updated_at) VALUES (?, 0, ?, '{}', ?, 'payment_pending', ?, ?, ?)`,
      publicId,
      channelId,
      methodId,
      NOW + 60_000,
      NOW - 1_000_000,
      NOW - 1_000_000,
    )
  const ctx = { platform: sqlitePlatform(db), now: NOW }
  const payments = {
    all: () => [
      { id: methodId, handler: { fetchStatus: boom }, args: {} } as unknown as PaymentMethod,
    ],
  }
  const timeoutRefund = () =>
    createRefund(ctx, {
      paymentPublicId: "pay_1",
      amount: 1000,
      idempotencyKey: "k1",
      handler: { refund: boom } as unknown as PaymentHandler,
      args: {},
    })
  const one = (query: string) => db.prepare(query).pluck().get()
  return { ctx, payments, reservation, timeoutRefund, one }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describeOnTargets("reconcileJob provider errors", (getDb) => {
  it("reports a failed status read and keeps checking the next reservation", async () => {
    const { ctx, payments, reservation, one } = setup(getDb())
    reservation("rsv_a")
    reservation("rsv_b")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const result = await reconcileJob(ctx, { payments })
    expect(result).toEqual({ checked: 2, changed: 0, refunds: 0 })
    expect(warn).toHaveBeenCalledTimes(2)
    const line = String(warn.mock.calls[0]?.[0])
    expect(line).toMatch(
      /^\[checkout\.reconcile\] skipped reservation rsv_[ab]: Error: provider down/,
    )
    expect(line.length).toBeLessThan(260)
    expect(one("SELECT count(*) FROM checkout_reservations WHERE status = 'payment_pending'")).toBe(
      2,
    )
  })

  it("ignores an answer about another reservation and a method that cannot be asked", async () => {
    const { ctx, payments, reservation, one } = setup(getDb())
    reservation("rsv_a")
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const asking = (handler: unknown) => ({
      all: () => payments.all().map((method) => ({ ...method, handler }) as PaymentMethod),
    })
    const other = asking({
      fetchStatus: async () => ({
        kind: "paid",
        reservationPublicId: "rsv_b",
        amount: 1000,
        currency: "USD",
        providerReference: "ext_2",
      }),
    })
    expect(await reconcileJob(ctx, { payments: other })).toMatchObject({ checked: 1, changed: 0 })
    expect(await reconcileJob(ctx, { payments: asking({}) })).toMatchObject({ checked: 0 })
    expect(warn).not.toHaveBeenCalled()
    expect(one("SELECT count(*) FROM payments")).toBe(1)
    expect(one("SELECT status FROM checkout_reservations WHERE public_id = 'rsv_a'")).toBe(
      "payment_pending",
    )
  })

  it("reports a failed refund lookup and leaves the refund unknown", async () => {
    const { ctx, payments, timeoutRefund, one } = setup(getDb())
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const started = await timeoutRefund()
    expect(started.state).toBe("unknown")
    expect(String(warn.mock.calls[0]?.[0])).toMatch(
      new RegExp(
        `^\\[payments\\.refund\\] refund ${started.refundPublicId} unknown: Error: provider down`,
      ),
    )
    warn.mockClear()
    const result = await reconcileJob(ctx, { payments })
    expect(result.refunds).toBe(0)
    expect(String(warn.mock.calls[0]?.[0])).toMatch(
      new RegExp(`^\\[checkout\\.reconcile\\] refund ${started.refundPublicId} unresolved: Error:`),
    )
    expect(one("SELECT state FROM refunds")).toBe("unknown")
    expect(one("SELECT refunded_amount FROM payments WHERE public_id = 'pay_1'")).toBe(0)
  })
})
