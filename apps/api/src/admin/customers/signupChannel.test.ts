import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, type Json, NOW } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("admin customers from storefront sign-up", () => {
  it("creates the customer_channel link and lists the sign-up customer in its channel", async () => {
    const h = await commerceHarness(closers)
    h.run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, default_lang, langs,
         created_at, updated_at)
       VALUES ('chn_other', 'other', 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
      NOW,
      NOW,
    )
    const headers = { "x-openmers-channel": "other" }
    const email = "signup-other@example.com"
    const password = "correct-password-1"
    const guest = h.client()
    expect(
      (await guest.call("shop/account/auth/signUp", { email, password }, headers)).status,
    ).toBe(200)
    const payload = h.one<string>(
      "SELECT payload FROM outbox WHERE event = 'customer.verification_email' ORDER BY id DESC LIMIT 1",
    )
    expect(
      (
        await guest.call(
          "shop/account/auth/verifyEmail",
          { token: (JSON.parse(payload) as Json).token },
          headers,
        )
      ).status,
    ).toBe(200)
    const otherId = h.one<number>("SELECT id FROM channels WHERE code = 'other'")
    expect(
      h.one<number>(
        `SELECT channel_id FROM customer_channels
         WHERE customer_id = (SELECT id FROM customers WHERE email_normalized = ?)`,
        email,
      ),
    ).toBe(otherId)
    expect(
      h.one<number>(
        "SELECT count(*) FROM customer_channels WHERE customer_id = (SELECT id FROM customers WHERE email_normalized = ?)",
        email,
      ),
    ).toBe(1)

    const a = await admin(h)
    const list = await a.call("admin/customers/list", { q: email }, headers)
    expect(list.status).toBe(200)
    expect(list.json.items.map((c: { email: string }) => c.email)).toEqual([email])
  })
})
