import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, NOW, signedIn } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("shop account credit history", () => {
  it("returns only the session customer's entries, newest first, capped at 20", async () => {
    const h = await commerceHarness(closers)
    const own = await signedIn(h, "own@example.com")
    await signedIn(h, "other@example.com")
    const channelId = h.one<number>("SELECT id FROM channels WHERE code = 'main'")
    const ownId = h.one<number>("SELECT id FROM customers WHERE email = 'own@example.com'")
    const otherId = h.one<number>("SELECT id FROM customers WHERE email = 'other@example.com'")
    for (let i = 0; i < 22; i++) {
      h.run(
        `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
           reason, created_at) VALUES (?, ?, ?, ?, 'USD', ?, ?)`,
        `scr_own${i}`,
        channelId,
        ownId,
        i % 2 === 0 ? 100 : -50,
        `own ${i}`,
        NOW + i,
      )
    }
    h.run(
      `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
         reason, created_at) VALUES ('scr_other', ?, ?, 999, 'USD', 'secret', ?)`,
      channelId,
      otherId,
      NOW + 100,
    )
    const res = await own.call("shop/account/credit/history", {})
    expect(res.status).toBe(200)
    const entries = res.json.entries as Record<string, unknown>[]
    expect(entries).toHaveLength(20)
    expect(entries.map((e) => e.reason)).toEqual(
      Array.from({ length: 20 }, (_, k) => `own ${21 - k}`),
    )
    for (const entry of entries) {
      expect(Object.keys(entry).sort()).toEqual(["amount", "createdAt", "currency", "reason"])
    }
    expect(entries[0]).toMatchObject({ amount: -50, currency: "USD", createdAt: NOW + 21 })
    expect(JSON.stringify(entries)).not.toContain("secret")
  })
})
