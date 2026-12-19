import { describe, expect, it } from "vitest"
import { guestPurchase, NOW } from "../../shop/checkout/testHarness"
import { customerId, withAdmin } from "./anonymize.testUtils"

function grant(h: Parameters<typeof customerId>[0], id: number, amount: number, currency = "USD") {
  const channelId = h.one<number>("SELECT id FROM channels WHERE code = 'main'")
  h.run(
    `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
       reason, created_at) VALUES (?, ?, ?, ?, ?, 'Seeded credit', ?)`,
    `scr_route_${id}_${amount}_${currency}`,
    channelId,
    id,
    amount,
    currency,
    NOW,
  )
}

describe("admin customers credit routes", () => {
  it("answers 401 without a session and 403 without customers:write on adjust", async () => {
    const { h, owner, restricted } = await withAdmin(["customers:read"])
    await guestPurchase(h, 1, "credit-perm@example.com")
    const publicId = h.one<string>(
      "SELECT public_id FROM customers WHERE email_normalized = 'credit-perm@example.com'",
    )

    const anonymous = await h.client().call("admin/customers/credit/get", { customerId: publicId })
    expect(anonymous.status).toBe(401)
    expect(anonymous.json).toMatchObject({ code: "UNAUTHENTICATED" })

    const read = await owner.call("admin/customers/credit/get", { customerId: publicId })
    expect(read.status).toBe(200)

    if (!restricted) throw new Error("restricted admin missing")
    const rc = h.client()
    expect((await rc.call("admin/auth/login", restricted)).status).toBe(200)
    const denied = await rc.call("admin/customers/credit/adjust", {
      customerId: publicId,
      amount: 100,
      reason: "Denied",
    })
    expect(denied.status).toBe(403)
    expect(denied.json).toMatchObject({ code: "FORBIDDEN" })
  })

  it("reports balance and ledger in the channel currency", async () => {
    const { h, owner: a } = await withAdmin()
    await guestPurchase(h, 1, "credit-currency@example.com")
    const id = customerId(h, "credit-currency@example.com")
    const publicId = h.one<string>("SELECT public_id FROM customers WHERE id = ?", id)
    grant(h, id, 1200, "USD")
    grant(h, id, 500, "EUR")

    const res = await a.call("admin/customers/credit/get", { customerId: publicId })
    expect(res.status).toBe(200)
    expect(res.json).toMatchObject({ balance: 1200, currency: "USD" })
    const entries = res.json.entries as { amount: number; currency: string; reason: string }[]
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ amount: 1200, currency: "USD", reason: "Seeded credit" })

    const adjusted = await a.call("admin/customers/credit/adjust", {
      customerId: publicId,
      amount: 300,
      reason: "Goodwill",
    })
    expect(adjusted.status).toBe(200)
    expect(adjusted.json).toMatchObject({
      balance: 1500,
      entry: { amount: 300, currency: "USD", reason: "Goodwill" },
    })
  })

  it("refuses a zero amount as 400 and a negative balance as 409 CONFLICT", async () => {
    const { h, owner: a } = await withAdmin()
    await guestPurchase(h, 1, "credit-conflict@example.com")
    const id = customerId(h, "credit-conflict@example.com")
    const publicId = h.one<string>("SELECT public_id FROM customers WHERE id = ?", id)
    grant(h, id, 400, "USD")

    const zero = await a.call("admin/customers/credit/adjust", {
      customerId: publicId,
      amount: 0,
      reason: "Zero",
    })
    expect(zero.status).toBe(400)
    expect(zero.json).toMatchObject({ code: "INVALID_INPUT" })

    const overdraw = await a.call("admin/customers/credit/adjust", {
      customerId: publicId,
      amount: -401,
      reason: "Too much",
    })
    expect(overdraw.status).toBe(409)
    expect(overdraw.json).toMatchObject({ code: "CONFLICT" })
    expect(
      h.one<number>(
        "SELECT coalesce(sum(amount), 0) FROM store_credit_entries WHERE customer_id = ?",
        id,
      ),
    ).toBe(400)
  })
})
