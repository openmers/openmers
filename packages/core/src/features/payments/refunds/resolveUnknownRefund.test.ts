import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import type { PaymentHandler } from "../port/paymentHandler"
import { createRefund } from "./createRefund"
import { listUnknownRefunds, resolveUnknownRefund } from "./resolveUnknownRefund"
import { syncRefund } from "./syncRefund"

const LATER = NOW + 20 * 60_000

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
  const sync = (total: number, eventId: string) =>
    syncRefund(ctx, {
      methodId,
      reference: "ext_1",
      refundedAmount: total,
      currency: "USD",
      providerEventId: eventId,
    })
  // admin refund whose provider call times out (`unknown`)
  const timeout = (amount: number, key: string) =>
    createRefund(ctx, {
      paymentPublicId: "pay_1",
      amount,
      idempotencyKey: key,
      handler: {
        refund: async () => {
          throw new Error("timeout")
        },
      } as unknown as PaymentHandler,
      args: {},
    })
  // provider reporting `total`; `during` runs between the payment read and the write
  const resolve = async (
    total: number,
    during?: () => Promise<unknown>,
    at = LATER,
    currency = "USD",
  ) => {
    const [refund] = await listUnknownRefunds(ctx.platform)
    if (!refund) throw new Error("no unknown refund")
    const handler = {
      fetchStatus: async () => {
        await during?.()
        return total === 0
          ? { kind: "paid", reference: "ext_1", amount: 4000, currency, captured: true }
          : { kind: "refundSync", reference: "ext_1", refundedAmount: total, currency }
      },
    } as unknown as PaymentHandler
    return resolveUnknownRefund({ ...ctx, now: at }, { refund, handler, args: {} })
  }
  const total = () => one("SELECT refunded_amount FROM payments WHERE public_id = 'pay_1'")
  return { one, sync, timeout, resolve, total }
}

describeOnTargets("resolveUnknownRefund", (getDb) => {
  it("settles when the provider total covers the refund", async () => {
    const { timeout, resolve, total } = setup(getDb())
    await timeout(1000, "k1")
    expect(await resolve(1000)).toBe("settled")
    expect(total()).toBe(1000)
  })

  it("fails when the provider total did not move", async () => {
    const { timeout, resolve, total } = setup(getDb())
    await timeout(1000, "k1")
    // the timed-out call may still be running at the provider
    expect(await resolve(0, undefined, NOW + 60_000)).toBe("unresolved")
    expect(await resolve(0)).toBe("failed")
    expect(total()).toBe(0)
  })

  it("decides nothing on an answer in another currency", async () => {
    const { timeout, resolve, total } = setup(getDb())
    await timeout(1000, "k1")
    expect(await resolve(1000, undefined, LATER, "EUR")).toBe("unresolved")
    expect(await resolve(0, undefined, LATER, "EUR")).toBe("unresolved")
    expect(total()).toBe(0)
  })

  it("does not add the amount again when a webhook records it during resolve", async () => {
    const { timeout, resolve, sync, total } = setup(getDb())
    await timeout(1000, "k1")
    expect(await resolve(1000, () => sync(1000, "evt_1"))).toBe("unresolved")
    expect(total()).toBe(1000)
  })

  it("settles a timed-out refund when its webhook arrives", async () => {
    const { timeout, sync, total, one } = setup(getDb())
    const { refundPublicId } = await timeout(1000, "k1")
    expect(await sync(1000, "evt_1")).toEqual({ applied: true, refundPublicId })
    expect(await sync(1000, "evt_1")).toEqual({ applied: false })
    expect(one("SELECT group_concat(source || state) FROM refunds")).toBe("adminsettled")
    expect(total()).toBe(1000)
  })

  it("does not mark a refund failed when a provider row may include it", async () => {
    const { timeout, resolve, sync, total, one } = setup(getDb())
    await timeout(1000, "k1")
    expect(await sync(1500, "evt_1")).toMatchObject({ applied: true })
    expect(await resolve(1500)).toBe("unresolved")
    expect(one("SELECT state FROM refunds WHERE source = 'admin'")).toBe("unknown")
    expect(total()).toBe(1500)
  })

  it("does not settle on a total that another open admin refund explains", async () => {
    const { timeout, resolve, total, one } = setup(getDb())
    await timeout(1000, "k1")
    // second admin refund still in flight; the provider already counts it
    getDb()
      .prepare(
        `INSERT INTO refunds (public_id, payment_id, order_id, amount, currency, state, source,
           idempotency_key, created_at, updated_at)
         SELECT 'ref_b', id, order_id, 1500, 'USD', 'pending', 'admin', 'k2', ?, ? FROM payments`,
      )
      .run(NOW, NOW)
    expect(await resolve(1500)).toBe("unresolved")
    expect(total()).toBe(0)
    // both happened: the total covers every open refund
    expect(await resolve(2500)).toBe("settled")
    expect(total()).toBe(1000)
    expect(one("SELECT state FROM refunds WHERE public_id = 'ref_b'")).toBe("pending")
  })
})
