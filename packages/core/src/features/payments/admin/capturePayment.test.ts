import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it, vi } from "vitest"
import { stockSeed as baseSeed, NOW } from "../../orders/edit/__testing__/stockSeed"
import type { PaymentHandler } from "../port/paymentHandler"
import { type AdminPaymentCtx, CAPTURE_CLAIM_MS, capturePayment } from "./adminPayments"

function setup(db: Database.Database) {
  const one = (text: string, ...args: unknown[]) =>
    db
      .prepare(text)
      .pluck()
      .get(...args)
  return { one }
}

async function captureHarness(getDb: () => Database.Database) {
  const s = await baseSeed(getDb)
  const db = getDb()
  const { one } = setup(db)
  s.run(
    `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
       provider_reference, created_at, updated_at)
     VALUES ('pay_1', ?, ?, 2000, 'USD', 'authorized', 'ext_1', ?, ?)`,
    s.order,
    s.payment,
    NOW,
    NOW,
  )
  const ctx: AdminPaymentCtx = {
    ...s.ctx,
    actor: { type: "admin", id: 1, permissions: new Set(["orders:write"]) },
  }
  const methodOf = (capture: PaymentHandler["capture"]) => () => ({
    handler: { capture } as PaymentHandler,
    args: {},
  })
  const capture = (captureFn: PaymentHandler["capture"]) =>
    capturePayment(ctx, {
      paymentPublicId: "pay_1",
      methodOf: methodOf(captureFn),
    })
  return { s, one, ctx, capture, methodOf }
}

describeOnTargets("capturePayment claim", (getDb) => {
  it("never asks the provider for more than was authorized", async () => {
    const h = await captureHarness(getDb)
    const provider = vi.fn(async () => ({ ok: true as const }))
    await expect(
      capturePayment(h.ctx, {
        paymentPublicId: "pay_1",
        amount: 2001,
        methodOf: h.methodOf(provider),
      }),
    ).rejects.toMatchObject({ message: "capture exceeds authorization" })
    expect(provider).not.toHaveBeenCalled()
    expect(h.one("SELECT state FROM payments WHERE public_id = 'pay_1'")).toBe("authorized")
  })

  it("calls the provider once for two concurrent captures", async () => {
    const h = await captureHarness(getDb)
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let entered = () => {}
    const started = new Promise<void>((resolve) => {
      entered = resolve
    })
    const provider = vi.fn(async () => {
      entered()
      await gate
      return { ok: true as const }
    })
    const first = h.capture(provider)
    await started
    const second = h.capture(provider)
    const rejected = await second.then(
      () => Promise.reject(new Error("second capture should be refused")),
      (error: unknown) => error,
    )
    release()
    await expect(first).resolves.toEqual({ state: "settled" })
    expect(provider).toHaveBeenCalledTimes(1)
    expect(rejected).toMatchObject({ code: "INVALID_INPUT" })
    expect(rejected).toHaveProperty("message", "capture already in progress")
    expect(h.one("SELECT state FROM payments WHERE public_id = 'pay_1'")).toBe("settled")
    expect(h.one("SELECT capture_claimed_at FROM payments WHERE public_id = 'pay_1'")).toBe(null)
  })

  it("refuses when the order is cancelled", async () => {
    const h = await captureHarness(getDb)
    h.s.run("UPDATE orders SET state = 'cancelled' WHERE id = ?", h.s.order)
    const provider = vi.fn(async () => ({ ok: true as const }))
    await expect(h.capture(provider)).rejects.toMatchObject({
      code: "INVALID_INPUT",
      message: "order is cancelled",
    })
    expect(provider).not.toHaveBeenCalled()
    expect(h.one("SELECT state FROM payments WHERE public_id = 'pay_1'")).toBe("authorized")
  })

  it("releases the claim after a provider error and allows retry", async () => {
    const h = await captureHarness(getDb)
    const failing = vi.fn(async () => {
      throw new Error("provider timeout")
    })
    await expect(h.capture(failing)).rejects.toThrow("provider timeout")
    expect(h.one("SELECT capture_claimed_at FROM payments WHERE public_id = 'pay_1'")).toBe(null)
    const ok = vi.fn(async () => ({ ok: true as const }))
    await expect(h.capture(ok)).resolves.toEqual({ state: "settled" })
    expect(ok).toHaveBeenCalledTimes(1)
    expect(h.one("SELECT state FROM payments WHERE public_id = 'pay_1'")).toBe("settled")
  })

  it("releases the claim after a provider refusal", async () => {
    const h = await captureHarness(getDb)
    const refused = vi.fn(async () => ({ ok: false as const, reason: "declined" }))
    await expect(h.capture(refused)).rejects.toMatchObject({ code: "NOT_SUPPORTED" })
    expect(h.one("SELECT capture_claimed_at FROM payments WHERE public_id = 'pay_1'")).toBe(null)
    const ok = vi.fn(async () => ({ ok: true as const }))
    await expect(h.capture(ok)).resolves.toEqual({ state: "settled" })
  })

  it("forwards a deterministic idempotency key to the provider", async () => {
    const h = await captureHarness(getDb)
    const ok = vi.fn(async () => ({ ok: true as const }))
    await expect(h.capture(ok)).resolves.toEqual({ state: "settled" })
    expect(ok).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ publicId: "pay_1" }),
      2000,
      {},
      { idempotencyKey: "capture:pay_1:2000" },
    )
  })

  it("refuses the final flip when the claim was taken over during the provider call", async () => {
    const h = await captureHarness(getDb)
    const slow = vi.fn(async () => {
      // our lease expired and another admin re-claimed the payment
      h.s.run(
        "UPDATE payments SET capture_claimed_at = ? WHERE public_id = 'pay_1'",
        NOW + CAPTURE_CLAIM_MS + 1,
      )
      return { ok: true as const }
    })
    await expect(h.capture(slow)).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(h.one("SELECT state FROM payments WHERE public_id = 'pay_1'")).toBe("authorized")
    expect(h.one("SELECT capture_claimed_at FROM payments WHERE public_id = 'pay_1'")).toBe(
      NOW + CAPTURE_CLAIM_MS + 1,
    )
    expect(h.one("SELECT COUNT(*) FROM audit_log WHERE action = 'payments:capture'")).toBe(0)
  })

  it("reclaims a dead process's stale claim", async () => {
    const h = await captureHarness(getDb)
    h.s.run(
      "UPDATE payments SET capture_claimed_at = ? WHERE public_id = 'pay_1'",
      NOW - CAPTURE_CLAIM_MS - 1,
    )
    const ok = vi.fn(async () => ({ ok: true as const }))
    await expect(h.capture(ok)).resolves.toEqual({ state: "settled" })
    expect(ok).toHaveBeenCalledTimes(1)
  })
})
