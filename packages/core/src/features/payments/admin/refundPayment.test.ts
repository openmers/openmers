import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it, vi } from "vitest"
import { stockSeed as baseSeed, NOW } from "../../orders/edit/__testing__/stockSeed"
import type { PaymentHandler } from "../port/paymentHandler"
import { type AdminPaymentCtx, refundPayment } from "./adminPayments"

async function refundHarness(getDb: () => Database.Database) {
  const s = await baseSeed(getDb)
  const db = getDb()
  const one = (text: string) => db.prepare(text).pluck().get()
  for (const [id, ref] of [
    ["pay_1", "ext_1"],
    ["pay_2", "ext_2"],
  ]) {
    s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         provider_reference, created_at, updated_at)
       VALUES (?, ?, ?, 2000, 'USD', 'settled', ?, ?, ?)`,
      id,
      s.order,
      s.payment,
      ref,
      NOW,
      NOW,
    )
  }
  const ctx: AdminPaymentCtx = {
    ...s.ctx,
    actor: { type: "admin", id: 1, permissions: new Set(["orders:write"]) },
  }
  const provider = vi.fn<NonNullable<PaymentHandler["refund"]>>(async () => ({ ok: true }))
  const refund = (
    paymentPublicId: string,
    amount: number,
    idempotencyKey: string,
    viaProvider = true,
  ) =>
    refundPayment(ctx, {
      paymentPublicId,
      amount,
      idempotencyKey,
      methodOf: () => ({
        handler: (viaProvider ? { refund: provider } : {}) as PaymentHandler,
        args: {},
      }),
    })
  const audits = () =>
    (
      db
        .prepare("SELECT after FROM audit_log WHERE action = 'payments:refund' ORDER BY seq")
        .pluck()
        .all() as string[]
    ).map((after) => JSON.parse(after) as { refund: string; amount: number; state: string })
  return { one, provider, refund, audits }
}

describeOnTargets("refundPayment audit and idempotency", (getDb) => {
  for (const viaProvider of [true, false]) {
    const kind = viaProvider ? "provider" : "manual"
    it(`${kind}: a replay returns the prior outcome and writes no second audit row`, async () => {
      const h = await refundHarness(getDb)
      const first = await h.refund("pay_1", 500, "k-1", viaProvider)
      expect(first.state).toBe("settled")
      expect(await h.refund("pay_1", 500, "k-1", viaProvider)).toEqual(first)
      expect(h.audits()).toEqual([
        expect.objectContaining({ refund: first.refundPublicId, amount: 500, state: "settled" }),
      ])
      expect(h.one("SELECT count(*) FROM refunds")).toBe(1)
    })

    it(`${kind}: a key reused for another payment or amount is a conflict`, async () => {
      const h = await refundHarness(getDb)
      await h.refund("pay_1", 500, "k-1", viaProvider)
      const conflict = { code: "CONFLICT" }
      await expect(h.refund("pay_2", 500, "k-1", viaProvider)).rejects.toMatchObject(conflict)
      await expect(h.refund("pay_1", 400, "k-1", viaProvider)).rejects.toMatchObject(conflict)
      expect(h.one("SELECT count(*) FROM refunds")).toBe(1)
      expect(h.audits()).toHaveLength(1)
      expect(
        h.one(
          "SELECT refunded_amount + external_refunded_amount FROM payments WHERE public_id = 'pay_2'",
        ),
      ).toBe(0)
    })
  }

  it("audits a declined refund with its failed state, once", async () => {
    const h = await refundHarness(getDb)
    h.provider.mockResolvedValue({ ok: false, reason: "declined" })
    const out = await h.refund("pay_1", 500, "k-1")
    expect(out.state).toBe("failed")
    expect(await h.refund("pay_1", 500, "k-1")).toEqual(out)
    expect(h.audits()).toEqual([expect.objectContaining({ state: "failed" })])
    expect(h.one("SELECT refunded_amount FROM payments WHERE public_id = 'pay_1'")).toBe(0)
  })
})
