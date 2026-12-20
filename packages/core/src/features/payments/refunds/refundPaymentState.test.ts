import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it, vi } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import type { PaymentHandler } from "../port/paymentHandler"
import { createRefund } from "./createRefund"
import { markManualRefund } from "./markManualRefund"

function setup(db: Database.Database, state: string) {
  const s = seed(db)
  const methodId = db.prepare("SELECT id FROM payment_methods").pluck().get() as number
  s.run("UPDATE orders SET total_gross = 4000 WHERE id = ?", s.order)
  s.run(
    `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
       provider_reference, created_at, updated_at)
     VALUES ('pay_1', ?, ?, 4000, 'USD', ?, 'ext_1', ?, ?)`,
    s.order,
    methodId,
    state,
    NOW,
    NOW,
  )
  const refund = vi.fn(async () => ({ ok: true as const }))
  const ctx = { platform: sqlitePlatform(db), now: NOW }
  const one = (query: string) => db.prepare(query).pluck().get()
  const viaProvider = (key: string) =>
    createRefund(ctx, {
      paymentPublicId: "pay_1",
      amount: 1000,
      idempotencyKey: key,
      handler: { refund } as unknown as PaymentHandler,
      args: {},
    })
  const manual = (key: string) =>
    markManualRefund(ctx, { paymentPublicId: "pay_1", amount: 1000, idempotencyKey: key })
  return { refund, one, viaProvider, manual }
}

describeOnTargets("refunds require a settled payment", (getDb) => {
  for (const state of ["authorized", "declined", "cancelled"]) {
    it(`rejects a manual or provider refund on a ${state} payment`, async () => {
      const { refund, one, viaProvider, manual } = setup(getDb(), state)
      const notSettled = { code: "INVALID_INPUT", message: "payment not settled" }
      await expect(manual("m-1")).rejects.toMatchObject(notSettled)
      await expect(viaProvider("p-1")).rejects.toMatchObject(notSettled)
      expect(refund).not.toHaveBeenCalled()
      expect(one("SELECT count(*) FROM refunds")).toBe(0)
      expect(one("SELECT external_refunded_amount FROM payments")).toBe(0)
    })
  }

  it("records refunds on a settled payment and replays a recorded key", async () => {
    const { one, viaProvider, manual } = setup(getDb(), "settled")
    const first = await manual("m-1")
    expect(await manual("m-1")).toEqual(first)
    expect((await viaProvider("p-1")).state).toBe("settled")
    expect(one("SELECT external_refunded_amount FROM payments")).toBe(1000)
    expect(one("SELECT refunded_amount FROM payments")).toBe(1000)
    expect(one("SELECT count(*) FROM refunds WHERE state = 'settled'")).toBe(2)
  })
})
