import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { NOW, seed } from "../fulfillment/__testing__/seed"
import type { PaymentHandler } from "../payments/port/paymentHandler"
import { createRefund } from "../payments/refunds/createRefund"
import { markManualRefund } from "../payments/refunds/markManualRefund"
import { claimDownload, DigitalError, listDownloads } from "./entitlements"

const handler = { refund: async () => ({ ok: true as const }) } as unknown as PaymentHandler

async function setup(db: Database.Database) {
  const s = seed(db)
  s.run("UPDATE order_lines SET fulfillment_type = 'digital' WHERE id = ?", s.line)
  const physical = s.run(
    `INSERT INTO order_lines (public_id, order_id, variant_id, name, sku, unit_price_net,
       unit_price_gross, base_unit_price, quantity, stock_units, location_id, fulfillment_type)
     SELECT 'itm_phys', order_id, variant_id, name, sku, unit_price_net, unit_price_gross,
       base_unit_price, 1, 1, location_id, 'physical' FROM order_lines WHERE id = ?`,
    s.line,
  )
  const media = s.run(
    `INSERT INTO media (public_id, status, bucket, key, created_at, updated_at)
     VALUES ('med_1', 'ready', 'private', 'private/files/a.pdf', ?, ?)`,
    NOW,
    NOW,
  )
  s.run(
    `INSERT INTO digital_assets (variant_id, media_id, version, label, created_at)
     VALUES (?, ?, 1, 'a', ?)`,
    s.variant,
    media,
    NOW,
  )
  s.run("UPDATE orders SET total_gross = 4800 WHERE id = ?", s.order)
  s.run(
    `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
       created_at, updated_at) VALUES ('pay_1', ?, (SELECT id FROM payment_methods), 4800, 'USD',
       'settled', ?, ?)`,
    s.order,
    NOW,
    NOW,
  )
  const platform = sqlitePlatform(db)
  const one = (query: string) => db.prepare(query).pluck().get()
  const ctx = { platform, now: NOW }
  const ref = {
    orderPublicId: String(one("SELECT public_id FROM orders LIMIT 1")),
    channelId: s.channel,
  }
  const owner = {
    channelId: s.channel,
    customerId: Number(one("SELECT customer_id FROM orders LIMIT 1")),
  }
  const [item] = await listDownloads(ctx, ref)
  const claim = () =>
    claimDownload(ctx, item?.publicId ?? "", owner).then(
      () => "ok",
      (e) => (e instanceof DigitalError ? e.code : e),
    )
  const returnOf = (lineId: number, quantity: number) =>
    s.run(
      `INSERT INTO returns (public_id, order_id, lines, kind, state, created_at, updated_at)
       VALUES ('ret_1', ?, ?, 'withdrawal', 'received', ?, ?)`,
      s.order,
      JSON.stringify([{ order_line_id: lineId, quantity }]),
      NOW,
      NOW,
    )
  const refundReturn = (amount: number) =>
    createRefund(ctx, {
      paymentPublicId: "pay_1",
      amount,
      idempotencyKey: "return:ret_1:pay_1",
      returnPublicId: "ret_1",
      handler,
      args: {},
    })
  return { s, physical, one, claim, returnOf, refundReturn, ctx }
}

describeOnTargets("refund revokes digital entitlements", (getDb) => {
  it("a refund of the digital line revokes its download for good", async () => {
    const { s, one, claim, returnOf, refundReturn } = await setup(getDb())
    returnOf(s.line, 3)
    await refundReturn(3600)
    expect(one("SELECT revoked_at FROM digital_entitlements")).toBe(NOW)
    // a later rejected return no longer gives access back: the money went out
    s.run("UPDATE returns SET state = 'rejected'")
    expect(await claim()).toBe("DOWNLOAD_UNAVAILABLE")
    // redelivery is idempotent
    await refundReturn(3600)
    expect(one("SELECT count(*) FROM refunds")).toBe(1)
    expect(one("SELECT revoked_at FROM digital_entitlements")).toBe(NOW)
  })

  it("a refund of another line keeps the download", async () => {
    const { physical, one, claim, returnOf, refundReturn } = await setup(getDb())
    returnOf(physical, 1)
    await refundReturn(1200)
    expect(one("SELECT revoked_at FROM digital_entitlements")).toBeNull()
    expect(await claim()).toBe("ok")
  })

  it("a partial refund that does not cover the line keeps the download", async () => {
    const { s, one, claim, returnOf, refundReturn, ctx } = await setup(getDb())
    // amount-only refund names no line
    await markManualRefund(ctx, { paymentPublicId: "pay_1", amount: 1200 })
    // a return of part of the digital quantity does not withdraw the line
    returnOf(s.line, 1)
    await refundReturn(1200)
    expect(one("SELECT revoked_at FROM digital_entitlements")).toBeNull()
    expect(await claim()).toBe("ok")
  })
})
