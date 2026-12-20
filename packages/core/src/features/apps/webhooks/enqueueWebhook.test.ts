import { createAdminUser, describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { seed as fulfillmentSeed } from "../../fulfillment/__testing__/seed"
import { createFulfillment } from "../../fulfillment/create/createFulfillment"
import { approveReturn } from "../../fulfillment/returns/approveReturn"
import { rejectReturn } from "../../fulfillment/returns/rejectReturn"
import { requestReturn } from "../../fulfillment/returns/requestReturn"
import { markDelivered } from "../../fulfillment/state/markDelivered"
import { markShipped } from "../../fulfillment/state/markShipped"
import { cancelOrder } from "../../orders/cancel/cancelOrder"
import { stockSeed } from "../../orders/edit/__testing__/stockSeed"
import { markManualRefund } from "../../payments/refunds/markManualRefund"
import { installPrivateApp } from "../install/installPrivateApp"

const NOW = 1_700_000_000_000
const DAY = 86_400_000
const TOPICS = [
  "order.cancelled",
  "refund.settled",
  "order.fulfilled",
  "fulfillment.shipped",
  "fulfillment.delivered",
  "return.requested",
  "return.approved",
  "return.rejected",
]

function hookPlatform(conn: Database.Database) {
  const p = sqlitePlatform(conn)
  return { ...p, secrets: { kek: "test-kek" } }
}

async function subscribe(conn: Database.Database) {
  const p = hookPlatform(conn)
  await createAdminUser(conn, {
    id: 1,
    publicId: "adm_wh_test01",
    name: "Admin",
    email: "admin@example.com",
    now: NOW,
  })
  await installPrivateApp(
    p,
    {
      name: "Hook",
      permissions: [],
      installedByAdminId: 1,
      webhooks: TOPICS.map((topic) => ({ topic, url: "https://app.example/hooks" })),
      allowPrivateWebhooks: true,
    },
    NOW,
  )
  return p
}

function webhookRows(conn: Database.Database, event: string): number {
  return conn
    .prepare("SELECT count(*) FROM outbox WHERE kind = 'webhook' AND event = ?")
    .pluck()
    .get(event) as number
}

describeOnTargets("webhook fan-out", (getDb) => {
  it("wires order.cancelled in the same write as the domain event", async () => {
    const conn = getDb()
    await subscribe(conn)
    const s = await stockSeed(getDb)
    await cancelOrder(
      { ...s.ctx, now: NOW + 5 },
      { orderPublicId: "ord_st", methodOf: () => undefined },
    )
    expect(webhookRows(conn, "order.cancelled")).toBe(1)
  })

  it("wires refund.settled in the same write as the refund", async () => {
    const conn = getDb()
    await subscribe(conn)
    const s = fulfillmentSeed(conn)
    const methodId = conn.prepare("SELECT id FROM payment_methods").pluck().get() as number
    s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         created_at, updated_at) VALUES ('pay_wh', ?, ?, 4000, 'USD', 'settled', ?, ?)`,
      s.order,
      methodId,
      NOW,
      NOW,
    )
    await markManualRefund(
      { platform: sqlitePlatform(conn), now: NOW },
      { paymentPublicId: "pay_wh", amount: 1000 },
    )
    expect(webhookRows(conn, "refund.settled")).toBe(1)
  })

  it("wires order.fulfilled, fulfillment.shipped and fulfillment.delivered", async () => {
    const conn = getDb()
    await subscribe(conn)
    const s = fulfillmentSeed(conn)
    const ctx = {
      platform: sqlitePlatform(conn),
      now: NOW,
      actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
      requestId: "req-1",
      channelId: s.channel,
    }
    const orderPublicId = conn
      .prepare("SELECT public_id FROM orders WHERE id = ?")
      .pluck()
      .get(s.order) as string
    const { publicId } = await createFulfillment(ctx, {
      orderPublicId,
      lines: [{ id: s.line, quantity: 1 }],
    })
    expect(webhookRows(conn, "order.fulfilled")).toBe(1)
    await markShipped(ctx, { fulfillmentPublicId: publicId })
    expect(webhookRows(conn, "fulfillment.shipped")).toBe(1)
    await markDelivered(ctx, { fulfillmentPublicId: publicId })
    expect(webhookRows(conn, "fulfillment.delivered")).toBe(1)
  })

  it("wires return.requested, return.approved and return.rejected", async () => {
    const conn = getDb()
    await subscribe(conn)
    const s = fulfillmentSeed(conn)
    const fulfillment = s.run(
      `INSERT INTO fulfillments (public_id, order_id, location_id, kind, state, handler_code,
         delivered_at, created_at, updated_at) VALUES ('ful_wh', ?, ?, 'physical', 'delivered',
         'manual', ?, ?, ?)`,
      s.order,
      s.location,
      NOW - DAY,
      NOW,
      NOW,
    )
    s.run(
      "INSERT INTO fulfillment_lines (fulfillment_id, order_line_id, quantity) VALUES (?, ?, 3)",
      fulfillment,
      s.line,
    )
    const ctx = {
      platform: sqlitePlatform(conn),
      now: NOW,
      actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
      requestId: "req-1",
      channelId: s.channel,
    }
    const one = (query: string, ...args: unknown[]) =>
      conn
        .prepare(query)
        .pluck()
        .get(...args) as string
    const orderPublicId = one("SELECT public_id FROM orders WHERE id = ?", s.order)
    const linePublicId = one("SELECT public_id FROM order_lines WHERE id = ?", s.line)
    const first = await requestReturn(ctx, {
      orderPublicId,
      lines: [{ orderLinePublicId: linePublicId, quantity: 1 }],
      kind: "other",
    })
    expect(webhookRows(conn, "return.requested")).toBe(1)
    await approveReturn(ctx, { returnPublicId: first.publicId })
    expect(webhookRows(conn, "return.approved")).toBe(1)
    const second = await requestReturn(ctx, {
      orderPublicId,
      lines: [{ orderLinePublicId: linePublicId, quantity: 1 }],
      kind: "other",
    })
    await rejectReturn(ctx, { returnPublicId: second.publicId })
    expect(webhookRows(conn, "return.rejected")).toBe(1)
  })
})
