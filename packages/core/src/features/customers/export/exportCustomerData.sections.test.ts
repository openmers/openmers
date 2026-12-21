import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, setup } from "../merge/__testing__/seed"
import { exportCustomerData } from "./exportCustomerData"

describe("exportCustomerData ledger sections", () => {
  it("lists store credit entries, coupon usage and reservations of the customer only", async () => {
    const s = await setup()
    const c = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const other = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const run = (sql: string, ...args: unknown[]) =>
      Number(s.conn.prepare(sql).run(...args).lastInsertRowid)
    const credit = (n: number, customerId: number, reason: string) =>
      run(
        `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency, reason, created_at)
         VALUES (?, ?, ?, 500, 'USD', ?, ?)`,
        `sce_exp${n}`,
        s.channelId,
        customerId,
        reason,
        NOW,
      )
    credit(1, c.id, "goodwill")
    credit(2, other.id, "not mine")
    const promo = run(
      `INSERT INTO promotions (public_id, name, enabled, priority, coupon_code, conditions, actions,
         stackable, created_at, updated_at)
       VALUES ('prm_exp', 'Spring', 1, 0, 'SPRING', '[]', '[{"code":"linePercent","args":{"bp":1000}}]', 1, ?, ?)`,
      NOW,
      NOW,
    )
    const usage = (n: number, customerId: number | null, email: string) => {
      const rsv = run(
        `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
           payment_method_id, status, expires_at, created_at, updated_at)
         VALUES (?, 0, ?, ?, ?, 'released', ?, ?, ?)`,
        `rsv_exp${n}`,
        s.channelId,
        JSON.stringify({ customerId, email, lines: [{ variantPublicId: "var_x", quantity: 2 }] }),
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

    const out = await exportCustomerData(s.platform, {
      customerId: c.id,
      channelId: s.channelId,
      now: NOW,
    })

    expect(out?.storeCredit).toEqual([
      expect.objectContaining({ id: "sce_exp1", amount: 500, reason: "goodwill" }),
    ])
    expect(out?.couponUsage).toHaveLength(2)
    expect(out?.couponUsage[0]).toMatchObject({ promotion: "Spring", couponCode: "SPRING" })
    expect(out?.checkoutReservations.map((r) => r.id).sort()).toEqual(["rsv_exp1", "rsv_exp2"])
    expect(out?.checkoutReservations[0]?.lines).toEqual([
      { variantId: "var_x", quantity: 2, personalization: null },
    ])
    expect(out?.truncated).toEqual([])
  })
})
