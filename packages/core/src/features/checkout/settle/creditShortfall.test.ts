import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import { listMethodMismatches } from "../../payments/admin/listMethodMismatches"
import { settle } from "./settle"

const NOW = 1_700_000_000_000

async function setup(getDb: () => Database.Database) {
  const conn = getDb()
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_credit", code: "main", domain: "credit.test" },
    NOW,
  )
  const channel = (await loadChannels(platform))[0]
  if (!channel) throw new Error("channel missing")
  const run = (text: string, ...args: unknown[]) =>
    Number(conn.prepare(text).run(...args).lastInsertRowid)
  const method = run(
    `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
     VALUES ('pm_card', 'pm_card', 0, 'manual', ?, ?)`,
    NOW,
    NOW,
  )
  const customer = run(
    `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
     VALUES ('cus_credit', 'credit@example.com', 'credit@example.com', 'checkout', ?, ?)`,
    NOW,
    NOW,
  )
  const credit = (amount: number) =>
    run(
      `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
         reason, created_at) VALUES (?, ?, ?, ?, 'USD', 'test', ?)`,
      `scr_${amount}_${Math.random()}`,
      channel.id,
      customer,
      amount,
      NOW,
    )
  const snapshot = JSON.stringify({
    currency: "USD",
    customerId: customer,
    companyId: null,
    totals: { subtotal: 1000, discount: 0, net: 1000, tax: 0, gross: 1000 },
    storeCredit: { customerId: customer, amount: 300 },
  })
  run(
    `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
       payment_method_id, status, expires_at, created_at, updated_at)
     VALUES ('rsv_credit', 0, ?, ?, ?, 'active', ?, ?, ?)`,
    channel.id,
    snapshot,
    method,
    NOW + 60_000,
    NOW,
    NOW,
  )
  const count = (text: string) => conn.prepare(text).pluck().get() as number
  return { platform, channel, method, credit, conn, count }
}

describeOnTargets("settlement after the store credit dropped", (getDb) => {
  it("refuses the captured payment once, places no order and lets the hold go", async () => {
    const s = await setup(getDb)
    s.credit(300)
    s.credit(-200) // spent elsewhere after the card was charged for gross - credit
    const input = {
      reservationPublicId: "rsv_credit",
      payment: {
        amount: 700,
        currency: "USD",
        reference: "ref_1",
        state: "settled" as const,
        methodId: s.method,
      },
    }
    const ctx = { platform: s.platform, now: NOW }
    await expect(settle(ctx, input)).rejects.toMatchObject({ code: "PAYMENT_MISMATCH" })
    await expect(settle(ctx, input)).rejects.toMatchObject({ code: "PAYMENT_MISMATCH" })

    expect(s.count("SELECT count(*) FROM orders")).toBe(0)
    expect(s.count("SELECT count(*) FROM payments")).toBe(0)
    expect(s.count(`SELECT count(*) FROM audit_log WHERE action = 'payment:method_mismatch'`)).toBe(
      1,
    )
    expect(
      s.conn
        .prepare("SELECT status FROM checkout_reservations WHERE public_id = 'rsv_credit'")
        .pluck()
        .get(),
    ).toBe("failed")
    const listed = await listMethodMismatches(s.platform, { channelId: s.channel.id })
    expect(listed).toMatchObject([
      { reservation: "rsv_credit", event: "capture", reference: "ref_1", amount: 700 },
    ])
  })
})
