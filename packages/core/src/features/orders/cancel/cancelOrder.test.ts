import { describeOnTargets } from "@openmers/test-utils"
import { expect, it, vi } from "vitest"
import { createFulfillment } from "../../fulfillment/create/createFulfillment"
import { cancelFulfillment } from "../../fulfillment/state/cancelFulfillment"
import { CAPTURE_CLAIM_MS } from "../../payments/admin/adminPayments"
import type { PaymentHandler } from "../../payments/port/paymentHandler"
import { NOW, stockSeed as setup } from "../edit/__testing__/stockSeed"
import { cancelOrder } from "./cancelOrder"

const failNext = vi.hoisted(() => ({ count: 0 }))

vi.mock("../../payments/refunds/createRefund", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../payments/refunds/createRefund")>()
  return {
    ...real,
    createRefund: async (...args: Parameters<typeof real.createRefund>) => {
      if (failNext.count > 0) {
        failNext.count--
        throw new Error("database is locked")
      }
      return real.createRefund(...args)
    },
  }
})

describeOnTargets("cancelOrder refunds", (getDb) => {
  it("keeps refunding the other payments when one refund throws", async () => {
    const s = await setup(getDb)
    for (const publicId of ["pay_a", "pay_b"]) {
      s.run(
        `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
           created_at, updated_at) VALUES (?, ?, ?, 1000, 'USD', 'settled', ?, ?)`,
        publicId,
        s.order,
        s.payment,
        NOW,
        NOW,
      )
    }
    const refund = vi.fn(async () => ({ ok: true as const }))
    const method = { handler: { refund } as unknown as PaymentHandler, args: {} }
    failNext.count = 1
    const result = await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => method },
    )
    expect(result.cancelled).toBe(true)
    expect(result.failedRefunds).toEqual([
      { paymentPublicId: "pay_a", error: "database is locked" },
    ])
    expect(result.refunds.map((r) => r.state)).toEqual(["settled"])
    expect(refund).toHaveBeenCalledTimes(1)
    expect(s.one("SELECT refunded_amount FROM payments WHERE public_id = 'pay_b'")).toBe(1000)
    expect(s.one("SELECT state FROM orders")).toBe("cancelled")
  })

  it("refunds only what pending and unknown admin refunds leave over", async () => {
    const s = await setup(getDb)
    s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         created_at, updated_at) VALUES ('pay_a', ?, ?, 1000, 'USD', 'settled', ?, ?)`,
      s.order,
      s.payment,
      NOW,
      NOW,
    )
    const payId = s.one("SELECT id FROM payments WHERE public_id = 'pay_a'")
    for (const [publicId, state] of [
      ["ref_p", "pending"],
      ["ref_u", "unknown"],
      ["ref_f", "failed"],
    ]) {
      s.run(
        `INSERT INTO refunds (public_id, payment_id, order_id, amount, currency, state, lines,
           source, created_at, updated_at) VALUES (?, ?, ?, 200, 'USD', ?, '[]', 'admin', ?, ?)`,
        publicId,
        payId,
        s.order,
        state,
        NOW,
        NOW,
      )
    }
    const refund = vi.fn(async (..._args: unknown[]) => ({ ok: true as const }))
    const method = { handler: { refund } as unknown as PaymentHandler, args: {} }
    const result = await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => method },
    )
    expect(result.failedRefunds).toEqual([])
    expect(result.refunds.map((r) => r.state)).toEqual(["settled"])
    // 1000 - 200 pending - 200 unknown; the failed one no longer counts
    expect(refund.mock.calls[0]?.[2]).toBe(600)
  })
})

describeOnTargets("cancelOrder snapshot fallback", (getDb) => {
  it("cancels without releasing stock when the snapshot has no allocation array", async () => {
    const s = await setup(getDb)
    s.run("UPDATE checkout_reservations SET snapshot = ? WHERE id = ?", "{}", s.order)
    const result = await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => undefined },
    )
    expect(result.cancelled).toBe(true)
    expect(s.one("SELECT state FROM orders")).toBe("cancelled")
    expect(s.one("SELECT reserved FROM stock_levels WHERE variant_id = ?", s.pen)).toBe(2)
  })
})

describeOnTargets("cancelOrder write-time fulfillment guard", (getDb) => {
  it("loses to a concurrent fulfillment without releasing stock", async () => {
    const s = await setup(getDb)
    s.run("UPDATE orders SET payment_status = 'paid' WHERE id = ?", s.order)
    const lineId = Number(s.one("SELECT id FROM order_lines LIMIT 1"))
    const real = s.ctx.platform
    let raced = false
    const racing = {
      ...real,
      batch: async (queries: Parameters<typeof real.batch>[0]) => {
        const rows = await real.batch(queries)
        if (!raced) {
          raced = true
          await createFulfillment(
            {
              platform: real,
              now: NOW + 2,
              actor: { type: "admin", id: 1, permissions: new Set(["orders:write"]) },
              requestId: "req_race",
              channelId: s.ctx.channelId,
            },
            { orderPublicId: "ord_st", lines: [{ id: lineId, quantity: 1 }] },
          )
        }
        return rows
      },
    }
    const result = await cancelOrder(
      { ...s.ctx, platform: racing, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => undefined },
    )
    expect(result.cancelled).toBe(false)
    expect(s.one("SELECT state FROM orders")).toBe("placed")
    expect(s.one("SELECT fulfillment_status FROM orders")).toBe("partially_fulfilled")
    expect(s.one("SELECT reserved FROM stock_levels WHERE variant_id = ?", s.pen)).toBe(1)
    expect(s.one("SELECT count(*) FROM stock_movements WHERE kind = 'release'")).toBe(0)
  })
})

describeOnTargets("cancelOrder after a cancelled shipment", (getDb) => {
  it("says so when part of the order is already on a shipment", async () => {
    const s = await setup(getDb)
    s.run("UPDATE orders SET fulfillment_status = 'partially_fulfilled' WHERE id = ?", s.order)
    await expect(
      cancelOrder(s.ctx, { orderPublicId: "ord_st", methodOf: () => undefined }),
    ).rejects.toMatchObject({ code: "INVALID_TRANSITION" })
  })

  it("releases the reservation once and leaves other reservations alone", async () => {
    const s = await setup(getDb)
    s.run("UPDATE orders SET payment_status = 'paid' WHERE id = ?", s.order)
    // 3 more units reserved by other orders at the same level
    s.run("UPDATE stock_levels SET reserved = reserved + 3 WHERE variant_id = ?", s.pen)
    const lineId = Number(s.one("SELECT id FROM order_lines LIMIT 1"))
    const { publicId } = await createFulfillment(s.ctx, {
      orderPublicId: "ord_st",
      lines: [{ id: lineId, quantity: 2 }],
    })
    await cancelFulfillment(s.ctx, { fulfillmentPublicId: publicId })
    const result = await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => undefined },
    )
    expect(result.cancelled).toBe(true)
    expect(s.reserved(s.pen)).toBe(3)
    expect(s.one("SELECT on_hand FROM stock_levels WHERE variant_id = ?", s.pen)).toBe(10)
  })
})

describeOnTargets("cancelOrder capture claim guard", (getDb) => {
  it("refuses to cancel while a payment capture holds a live claim", async () => {
    const s = await setup(getDb)
    s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         capture_claimed_at, created_at, updated_at)
       VALUES ('pay_claim', ?, ?, 2000, 'USD', 'authorized', ?, ?, ?)`,
      s.order,
      s.payment,
      NOW + 5,
      NOW,
      NOW,
    )
    await expect(
      cancelOrder(
        { ...s.ctx, now: NOW + 5 },
        { orderPublicId: "ord_st", methodOf: () => undefined },
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    expect(s.one("SELECT state FROM orders")).toBe("placed")
    expect(s.one("SELECT state FROM payments WHERE public_id = 'pay_claim'")).toBe("authorized")
    expect(s.one("SELECT reserved FROM stock_levels WHERE variant_id = ?", s.pen)).toBe(2)
  })

  it("ignores a stale capture claim whose lease expired", async () => {
    const s = await setup(getDb)
    s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         capture_claimed_at, created_at, updated_at)
       VALUES ('pay_claim', ?, ?, 2000, 'USD', 'settled', ?, ?, ?)`,
      s.order,
      s.payment,
      NOW - CAPTURE_CLAIM_MS - 1,
      NOW,
      NOW,
    )
    const result = await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => undefined },
    )
    expect(result.cancelled).toBe(true)
    expect(s.one("SELECT state FROM orders")).toBe("cancelled")
  })
})
