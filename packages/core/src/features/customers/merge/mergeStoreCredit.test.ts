import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, setup } from "./__testing__/seed"
import { mergeCustomers } from "./mergeCustomers"

describe("mergeCustomers store credit", () => {
  it("moves the source ledger and redeemed gift cards to the keeper", async () => {
    const s = await setup()
    const keep = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const merge = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const credit = (publicId: string, customerId: number, amount: number, currency: string) =>
      s.conn
        .prepare(
          `INSERT INTO store_credit_entries
             (public_id, channel_id, customer_id, amount, currency, reason, created_at)
           VALUES (?, ?, ?, ?, ?, 'manual', ?)`,
        )
        .run(publicId, s.channelId, customerId, amount, currency, NOW)
    credit("sce_keep", keep.id, 500, "USD")
    credit("sce_merge_grant", merge.id, 300, "USD")
    credit("sce_merge_spend", merge.id, -100, "USD")
    credit("sce_merge_eur", merge.id, 700, "EUR")
    s.conn
      .prepare(
        `INSERT INTO gift_cards (public_id, channel_id, code_hash, code_last4, amount, currency, status,
           redeemed_by_customer_id, redeemed_at, created_by, created_at)
         VALUES ('gc_merge', ?, 'hash', '1234', 300, 'USD', 'redeemed', ?, ?, ?, ?)`,
      )
      .run(s.channelId, merge.id, NOW, s.adminId, NOW)

    const balance = (customerId: number, currency: string) =>
      s.conn
        .prepare(
          "SELECT coalesce(sum(amount), 0) FROM store_credit_entries WHERE customer_id = ? AND currency = ?",
        )
        .pluck()
        .get(customerId, currency)
    await mergeCustomers(s.platform, {
      keepPublicId: keep.publicId,
      mergePublicId: merge.publicId,
      channelId: s.channelId,
    })

    expect(balance(keep.id, "USD")).toBe(700)
    expect(balance(keep.id, "EUR")).toBe(700)
    expect(balance(merge.id, "USD")).toBe(0)
    expect(s.conn.prepare("SELECT redeemed_by_customer_id FROM gift_cards").pluck().get()).toBe(
      keep.id,
    )
  })
})
