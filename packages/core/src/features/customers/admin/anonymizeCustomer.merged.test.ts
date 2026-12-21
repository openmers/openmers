import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, type Setup, setup } from "../merge/__testing__/seed"
import { mergeCustomers } from "../merge/mergeCustomers"
import { anonymizeCustomer } from "./anonymizeCustomer"

const run = (s: Setup, sql: string, ...args: unknown[]) =>
  Number(s.conn.prepare(sql).run(...args).lastInsertRowid)

function seedSource(s: Setup, customerId: number, email: string): number {
  const userId = run(
    s,
    `INSERT INTO users (name, email, email_verified, session_version, created_at, updated_at)
     VALUES ('U', ?, 1, 0, ?, ?)`,
    email,
    NOW,
    NOW,
  )
  s.conn
    .prepare(
      "UPDATE customers SET user_id = ?, first_name = 'Bea', last_name = 'Doe', phone = '+15550100' WHERE id = ?",
    )
    .run(userId, customerId)
  const promo = run(
    s,
    `INSERT INTO promotions (public_id, name, enabled, priority, per_customer_limit, conditions,
       actions, stackable, created_at, updated_at)
     VALUES ('prm_merged', 'P', 1, 0, 1, '[]', '[{"code":"linePercent","args":{"bp":1000}}]', 1, ?, ?)`,
    NOW,
    NOW,
  )
  const rsv = run(
    s,
    `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
       payment_method_id, status, expires_at, created_at, updated_at)
     VALUES ('rsv_merged', 0, ?, '{}', ?, 'released', ?, ?, ?)`,
    s.channelId,
    s.paymentMethodId,
    NOW,
    NOW,
    NOW,
  )
  run(
    s,
    `INSERT INTO promotion_usage (promotion_id, customer_id, email, reservation_id, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    promo,
    customerId,
    email,
    rsv,
    NOW,
  )
  return userId
}

describe("anonymizeCustomer merged sources", () => {
  it("erases the identity of rows merged into the customer, also through chains", async () => {
    const s = await setup()
    const a = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const b = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const bEmail = `${b.publicId}@example.com`
    const bUser = seedSource(s, b.id, bEmail)
    await mergeCustomers(s.platform, {
      keepPublicId: a.publicId,
      mergePublicId: b.publicId,
      channelId: s.channelId,
      now: NOW + 1,
    })
    // A chained source: C was merged into B before B was merged into A.
    const c = insertCustomer(s.conn, { channelIds: [s.channelId], mergedInto: b.id })
    s.conn
      .prepare("UPDATE customers SET state = 'disabled', first_name = 'Cy' WHERE id = ?")
      .run(c.id)

    const anonymize = () =>
      anonymizeCustomer(s.platform, {
        customerPublicId: a.publicId,
        channelId: s.channelId,
        now: NOW + 2,
      })
    const audits = () =>
      s.conn
        .prepare("SELECT count(*) FROM audit_log WHERE entity_public_id = ?")
        .pluck()
        .get(a.publicId)
    const auditsBefore = audits() as number
    expect(await anonymize()).toEqual({ changed: true })

    const row = (id: number) =>
      s.conn
        .prepare(
          "SELECT state, email, first_name, last_name, phone, user_id, merged_into FROM customers WHERE id = ?",
        )
        .get(id)
    expect(row(b.id)).toEqual({
      state: "anonymized",
      email: `anon+${b.id}@invalid`,
      first_name: null,
      last_name: null,
      phone: null,
      user_id: null,
      merged_into: a.id,
    })
    expect(row(c.id)).toMatchObject({
      state: "anonymized",
      email: `anon+${c.id}@invalid`,
      first_name: null,
    })
    expect(s.conn.prepare("SELECT count(*) FROM users WHERE id = ?").pluck().get(bUser)).toBe(0)
    expect(s.conn.prepare("SELECT email FROM promotion_usage").pluck().all()).toEqual([null])
    expect(audits()).toBe(auditsBefore + 1)

    expect(await anonymize()).toEqual({ changed: false })
    expect(audits()).toBe(auditsBefore + 1)
    expect(row(b.id)).toMatchObject({ state: "anonymized", email: `anon+${b.id}@invalid` })
  })
})
