import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it, vi } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../../fulfillment/__testing__/seed"
import { approveReturn, receiveReturn, requestReturn } from "../../fulfillment/returns"
import { getBalance } from "../../storeCredit/read"
import type { PaymentHandler } from "../port/paymentHandler"
import { markManualRefund } from "./markManualRefund"
import { createReturnRefundHandler } from "./returnRefund"

// order: 3 units at gross 1200 = 3600, paid with 1200 store credit + 2400 card
async function setup(db: Database.Database) {
  const s = seed(db)
  const one = (query: string, ...args: unknown[]) =>
    db
      .prepare(query)
      .pluck()
      .get(...args)
  const fulfillment = s.run(
    `INSERT INTO fulfillments (public_id, order_id, location_id, kind, state, handler_code,
       delivered_at, created_at, updated_at) VALUES ('ful_1', ?, ?, 'physical', 'delivered',
       'manual', ?, ?, ?)`,
    s.order,
    s.location,
    NOW,
    NOW,
    NOW,
  )
  s.run(
    "INSERT INTO fulfillment_lines (fulfillment_id, order_line_id, quantity) VALUES (?, ?, 3)",
    fulfillment,
    s.line,
  )
  const methodId = Number(one("SELECT id FROM payment_methods"))
  s.run(
    `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
       created_at, updated_at) VALUES ('pay_1', ?, ?, 2400, 'USD', 'settled', ?, ?)`,
    s.order,
    methodId,
    NOW,
    NOW,
  )
  const customerId = Number(one("SELECT id FROM customers WHERE public_id = 'cus_1'"))
  s.run(
    `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
       reason, order_id, created_at) VALUES ('scr_spend', ?, ?, -1200, 'USD', 'Order 2026-1', ?, ?)`,
    s.channel,
    customerId,
    s.order,
    NOW,
  )
  const platform = sqlitePlatform(db)
  const ctx = {
    platform,
    now: NOW,
    actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
    requestId: "req-1",
    channelId: s.channel,
  }
  const handler = {
    refund: vi.fn(async () => ({ ok: true as const })),
  } as unknown as PaymentHandler
  const run = createReturnRefundHandler(async () => ({
    all: () => [
      { id: methodId, code: "pm", name: "pm", position: 0, handler, args: {}, channelIds: [] },
    ],
  }))
  const returnAndRefund = async (quantity: number) => {
    const { publicId } = await requestReturn(ctx, {
      orderPublicId: String(one("SELECT public_id FROM orders WHERE id = ?", s.order)),
      lines: [
        {
          orderLinePublicId: String(one("SELECT public_id FROM order_lines WHERE id = ?", s.line)),
          quantity,
        },
      ],
      kind: "other",
    })
    await approveReturn(ctx, { returnPublicId: publicId })
    await receiveReturn(ctx, { returnPublicId: publicId })
    const job = { id: 1, publicId: "job", kind: "event" as const, appInstallationId: null }
    const payload = JSON.parse(
      String(
        one("SELECT payload FROM outbox WHERE event = 'return.refund_requested' ORDER BY id DESC"),
      ),
    )
    const once = () =>
      run(
        { ...job, topic: "return.refund_requested", payload, attempts: 0 },
        { platform, now: NOW },
      )
    await once()
    await once() // redelivery pays nothing twice
  }
  const card = () => Number(one("SELECT refunded_amount + external_refunded_amount FROM payments"))
  const credit = () => getBalance(platform, customerId, "USD")
  return { returnAndRefund, card, credit, platform, handler }
}

describeOnTargets("return refund with store credit (card first)", (getDb) => {
  it("a partial return the card covers restores no credit", async () => {
    const { returnAndRefund, card, credit } = await setup(getDb())
    await returnAndRefund(2)
    expect(card()).toBe(2400)
    expect(await credit()).toBe(-1200)
  })

  it("a later return the card can no longer cover restores the credit part", async () => {
    const { returnAndRefund, card, credit } = await setup(getDb())
    await returnAndRefund(2)
    await returnAndRefund(1)
    expect(card()).toBe(2400)
    expect(await credit()).toBe(0)
  })

  it("a full return refunds the card and restores all credit once", async () => {
    const { returnAndRefund, card, credit } = await setup(getDb())
    await returnAndRefund(3)
    expect(card()).toBe(2400)
    expect(await credit()).toBe(0)
  })

  it("an earlier card refund leaves the rest of a return as credit, never more", async () => {
    const { returnAndRefund, card, credit, platform } = await setup(getDb())
    await markManualRefund({ platform, now: NOW }, { paymentPublicId: "pay_1", amount: 1000 })
    await returnAndRefund(3)
    // 1000 + 1400 on the card + 1200 credit = the 3600 order, nothing paid twice
    expect(card()).toBe(2400)
    expect(await credit()).toBe(0)
  })

  it("a failed card refund keeps the card refundable: its redelivery restores no credit", async () => {
    const { returnAndRefund, card, credit, handler } = await setup(getDb())
    vi.mocked(handler.refund)?.mockResolvedValueOnce({ ok: false, reason: "declined" })
    await returnAndRefund(2)
    // the 2400 stays owed on the card (admin refunds it), never paid again as credit
    expect(card()).toBe(0)
    expect(await credit()).toBe(-1200)
  })
})
