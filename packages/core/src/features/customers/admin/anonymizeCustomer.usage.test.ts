import { describe, expect, it } from "vitest"
import { getGuestOrder, issueGuestToken } from "../../orders"
import { insertCustomer, insertOrder, NOW, setup } from "../merge/__testing__/seed"
import { anonymizeCustomer } from "./anonymizeCustomer"

describe("anonymizeCustomer coupon usage", () => {
  it("clears the e-mail on the customer's and on matching guest usage rows, keeping the rows", async () => {
    const s = await setup()
    const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const other = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const run = (sql: string, ...args: unknown[]) =>
      Number(s.conn.prepare(sql).run(...args).lastInsertRowid)
    const promo = run(
      `INSERT INTO promotions (public_id, name, enabled, priority, per_customer_limit, conditions,
         actions, stackable, created_at, updated_at)
       VALUES ('prm_anon', 'P', 1, 0, 1, '[]', '[{"code":"linePercent","args":{"bp":1000}}]', 1, ?, ?)`,
      NOW,
      NOW,
    )
    const usage = (n: number, customerId: number | null, email: string) => {
      const rsv = run(
        `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
           payment_method_id, status, expires_at, created_at, updated_at)
         VALUES (?, 0, ?, '{}', ?, 'released', ?, ?, ?)`,
        `rsv_anon${n}`,
        s.channelId,
        s.paymentMethodId,
        NOW,
        NOW,
        NOW,
      )
      run(
        `INSERT INTO promotion_usage (promotion_id, customer_id, email, reservation_id, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        promo,
        customerId,
        email,
        rsv,
        NOW,
      )
    }
    usage(1, c.id, `${c.publicId}@example.com`)
    usage(2, null, `${c.publicId}@example.com`)
    usage(3, other.id, `${other.publicId}@example.com`)

    await anonymizeCustomer(s.platform, {
      customerPublicId: c.publicId,
      channelId: s.channelId,
      now: NOW,
    })

    expect(s.conn.prepare("SELECT email FROM promotion_usage ORDER BY id").pluck().all()).toEqual([
      null,
      null,
      `${other.publicId}@example.com`,
    ])
  })
})

it("ends the order links that were e-mailed to the customer, and nobody else's", async () => {
  const s = await setup()
  const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
  const other = insertCustomer(s.conn, { channelIds: [s.channelId] })
  insertOrder(s, s.channelId, c.id, 1)
  insertOrder(s, s.channelId, other.id, 2)
  s.conn.prepare("UPDATE orders SET state = 'completed'").run()
  const ctx = { platform: s.platform, now: NOW }
  const mine = await issueGuestToken(ctx, "ord_merge1")
  const theirs = await issueGuestToken(ctx, "ord_merge2")
  const open = async (token: string) =>
    (await getGuestOrder(s.platform, { token, channelId: s.channelId })) !== null
  expect([await open(mine), await open(theirs)]).toEqual([true, true])
  await anonymizeCustomer(s.platform, {
    customerPublicId: c.publicId,
    channelId: s.channelId,
    now: NOW,
  })
  expect([await open(mine), await open(theirs)]).toEqual([false, true])
})
