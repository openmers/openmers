import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import { settle } from "./settle"

const NOW = 1_700_000_000_000

async function setup(getDb: () => Database.Database) {
  const conn = getDb()
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_terms", code: "main", domain: "terms.test" },
    NOW,
  )
  const channel = (await loadChannels(platform))[0]
  if (!channel) throw new Error("channel missing")
  const run = (text: string, ...args: unknown[]) =>
    Number(conn.prepare(text).run(...args).lastInsertRowid)
  const payment = run(
    `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
     VALUES ('pm_terms', 'pm_terms', 0, 'manual', ?, ?)`,
    NOW,
    NOW,
  )
  const customer = run(
    `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
     VALUES ('cus_terms', 'terms@example.com', 'terms@example.com', 'checkout', ?, ?)`,
    NOW,
    NOW,
  )
  const company = (terms: number | null) =>
    run(
      `INSERT INTO companies (public_id, name, status, payment_terms_days, version, created_at, updated_at)
       VALUES (?, 'Terms Co', 'approved', ?, 0, ?, ?)`,
      `com_terms_${terms ?? "none"}`,
      terms,
      NOW,
      NOW,
    )
  const reservation = (publicId: string, companyId: number | null) => {
    const snapshot = JSON.stringify({
      currency: "USD",
      customerId: customer,
      companyId,
      totals: { subtotal: 0, discount: 0, net: 0, tax: 0, gross: 0 },
    })
    return run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
         payment_method_id, status, expires_at, created_at, updated_at)
       VALUES (?, 0, ?, ?, ?, 'active', ?, ?, ?)`,
      publicId,
      channel.id,
      snapshot,
      payment,
      NOW + 60_000,
      NOW,
      NOW,
    )
  }
  const termsOf = (publicId: string) =>
    conn
      .prepare("SELECT payment_terms_days FROM orders WHERE public_id = ?")
      .pluck()
      .get(publicId) as number | null | undefined
  return { conn, platform, company, reservation, termsOf }
}

describeOnTargets("order payment terms snapshot", (getDb) => {
  it("stores the company's terms at order creation and keeps them after a company edit", async () => {
    const s = await setup(getDb)
    const companyId = s.company(30)
    s.reservation("rsv_terms_30", companyId)
    const result = await settle(
      { platform: s.platform, now: NOW },
      { reservationPublicId: "rsv_terms_30" },
    )
    expect(s.termsOf(result.orderPublicId)).toBe(30)

    s.conn.prepare("UPDATE companies SET payment_terms_days = 45 WHERE id = ?").run(companyId)
    expect(s.termsOf(result.orderPublicId)).toBe(30)
  })

  it("stores null when the order has no company", async () => {
    const s = await setup(getDb)
    s.reservation("rsv_terms_none", null)
    const result = await settle(
      { platform: s.platform, now: NOW },
      { reservationPublicId: "rsv_terms_none" },
    )
    expect(s.termsOf(result.orderPublicId)).toBeNull()
  })
})
