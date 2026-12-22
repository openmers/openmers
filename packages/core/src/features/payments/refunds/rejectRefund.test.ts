import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it, vi } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import { applyRefundFailed } from "../../reports/apply/applyRefundFailed"
import { applyRefundSettled } from "../../reports/apply/applyRefundSettled"
import type { PaymentHandler, RefundRejected } from "../port/paymentHandler"
import type { PaymentMethod } from "../registry/paymentMethods"
import { handleWebhook } from "../webhook/handleWebhook"
import { createRefund } from "./createRefund"
import { syncRefund } from "./syncRefund"

function setup(db: Database.Database) {
  const s = seed(db)
  const methodId = db.prepare("SELECT id FROM payment_methods").pluck().get() as number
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
  const ctx = { platform: sqlitePlatform(db), now: NOW }
  const one = (query: string) => db.prepare(query).pluck().get()
  const refund = (amount: number, key: string, onCall = async () => {}) =>
    createRefund(ctx, {
      paymentPublicId: "pay_1",
      amount,
      idempotencyKey: key,
      handler: {
        refund: async () => {
          await onCall()
          return { ok: true, providerRefundId: `re_${key}` }
        },
      } as unknown as PaymentHandler,
      args: {},
    })
  const sync = (total: number) =>
    syncRefund(ctx, {
      methodId,
      reference: "ext_1",
      refundedAmount: total,
      currency: "USD",
      providerEventId: `evt_${total}`,
    })
  // what the provider says is refunded in all; nothing unless a test sets it
  let provider = 0
  const fetchStatus = vi.fn(async () =>
    provider === 0
      ? { kind: "paid" }
      : {
          kind: "refundSync",
          reference: "ext_1",
          refundedAmount: provider,
          currency: "USD",
          eventId: `sync_${provider}`,
        },
  )
  const reject = (providerRefundId: string, amount: number, reference = "ext_1") => {
    const event: RefundRejected = {
      kind: "refundFailed",
      reference,
      providerRefundId,
      amount,
      currency: "USD",
    }
    const handler = { verifyWebhook: async () => event, fetchStatus }
    return handleWebhook(ctx, {
      method: { id: methodId, handler, args: {} } as unknown as PaymentMethod,
      request: { body: "", headers: new Headers() },
    })
  }
  const total = () => one("SELECT refunded_amount FROM payments")
  const status = () => one("SELECT payment_status FROM orders")
  return {
    ctx,
    one,
    refund,
    sync,
    reject,
    total,
    status,
    provider: (sum: number) => {
      provider = sum
    },
  }
}

describeOnTargets("a refund the provider rejects later", (getDb) => {
  it("takes the refund back once and lets it be refunded again", async () => {
    const t = setup(getDb())
    await t.refund(4000, "k1")
    expect(t.status()).toBe("refunded")
    expect(await t.reject("re_k1", 4000)).toEqual({ kind: "refundFailed", applied: true })
    expect(await t.reject("re_k1", 4000)).toEqual({ kind: "refundFailed", applied: false })
    expect([t.total(), t.status()]).toEqual([0, "paid"])
    expect(t.one("SELECT state FROM refunds")).toBe("failed")
    expect(t.one("SELECT count(*) FROM outbox WHERE event = 'refund.failed'")).toBe(1)
    expect(t.one("SELECT count(*) FROM audit_log WHERE action = 'payments:refund_failed'")).toBe(1)
    expect(await t.refund(4000, "k2")).toMatchObject({ state: "settled" })
    expect(t.total()).toBe(4000)
  })

  it("then counts a smaller refund made at the provider meanwhile", async () => {
    const t = setup(getDb())
    await t.refund(1000, "k1")
    t.provider(700)
    // hidden behind the rejected 1000 until that one is taken back
    expect(await t.sync(700)).toEqual({ applied: false })
    await t.reject("re_k1", 1000)
    await t.reject("re_k1", 1000)
    expect(t.total()).toBe(700)
    expect(t.one("SELECT count(*) FROM refunds WHERE state = 'settled'")).toBe(1)
  })

  it("rejects only the refund named, not another of the same amount", async () => {
    const t = setup(getDb())
    await t.refund(1000, "k1")
    await t.refund(1000, "k2")
    await t.reject("re_k1", 1000)
    expect(t.one("SELECT state FROM refunds WHERE idempotency_key = 'k2'")).toBe("settled")
    expect([t.total(), t.status()]).toEqual([1000, "partially_refunded"])
  })

  it("finds a refund made at the provider by its amount, once per event", async () => {
    const t = setup(getDb())
    await t.sync(700)
    await t.sync(1400)
    await t.reject("re_dash", 700)
    expect(await t.reject("re_dash", 700)).toMatchObject({ applied: false })
    expect(t.total()).toBe(700)
    expect(t.one("SELECT count(*) FROM refunds WHERE state = 'failed'")).toBe(1)
  })

  it("asks for a retry while the refund call is still open and ignores foreign payments", async () => {
    const t = setup(getDb())
    await t.refund(1000, "k1", async () => {
      await expect(t.reject("re_k1", 1000)).rejects.toMatchObject({ code: "REFUND_IN_FLIGHT" })
    })
    expect(await t.reject("re_x", 1000, "ext_other")).toMatchObject({ applied: false })
    expect(t.total()).toBe(1000)
    expect(await t.reject("re_k1", 1000)).toMatchObject({ applied: true })
  })

  it("takes the refund out of the daily report, whichever event runs first", async () => {
    const t = setup(getDb())
    const run = (event: string, handler: typeof applyRefundFailed) => {
      const row = getDb()
        .prepare("SELECT public_id AS publicId, payload FROM outbox WHERE event = ? LIMIT 1")
        .get(event) as { publicId: string; payload: string }
      const job = { publicId: row.publicId, payload: JSON.parse(row.payload) }
      return handler(job as never, t.ctx as never)
    }
    const booked = () => t.one("SELECT coalesce(sum(refunded_amount), 0) FROM stats_daily_sales")
    await t.refund(1000, "k1")
    await run("refund.settled", applyRefundSettled)
    expect(booked()).toBe(1000)
    await t.reject("re_k1", 1000)
    await run("refund.failed", applyRefundFailed)
    await run("refund.settled", applyRefundSettled)
    expect(booked()).toBe(0)
  })
})
