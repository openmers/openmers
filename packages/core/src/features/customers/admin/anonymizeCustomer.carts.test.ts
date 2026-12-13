import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, setup } from "../merge/__testing__/seed"
import { anonymizeCustomer } from "./anonymizeCustomer"

describe("anonymizeCustomer carts", () => {
  it("deletes active guest carts of the same e-mail and strips PII from closed ones", async () => {
    const s = await setup()
    const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const other = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const cart = (id: string, customerId: number | null, email: string, status: string) =>
      s.conn
        .prepare(
          `INSERT INTO carts (public_id, channel_id, customer_id, status, currency, email,
             shipping_address, billing_address, expires_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'USD', ?, '{"city":"X"}', '{"city":"X"}', ?, ?, ?)`,
        )
        .run(id, s.channelId, customerId, status, email, NOW + 86_400_000, NOW, NOW)
    const mail = `${c.publicId}@example.com`
    cart("crt_own", c.id, mail, "active")
    cart("crt_guest", null, mail.toUpperCase(), "active")
    cart("crt_closed", null, mail, "closed")
    cart("crt_other", null, `${other.publicId}@example.com`, "active")
    cart("crt_other_customer", other.id, mail, "active")

    const result = await anonymizeCustomer(s.platform, {
      customerPublicId: c.publicId,
      channelId: s.channelId,
      now: NOW,
    })

    expect(result.changed).toBe(true)
    const rows = s.conn
      .prepare(
        "SELECT public_id, email, shipping_address, billing_address FROM carts ORDER BY public_id",
      )
      .all()
    expect(rows).toEqual([
      { public_id: "crt_closed", email: null, shipping_address: null, billing_address: null },
      {
        public_id: "crt_other",
        email: `${other.publicId}@example.com`,
        shipping_address: '{"city":"X"}',
        billing_address: '{"city":"X"}',
      },
      {
        public_id: "crt_other_customer",
        email: mail,
        shipping_address: '{"city":"X"}',
        billing_address: '{"city":"X"}',
      },
    ])
  })
})
