import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, type Harness, NOW } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function reserve(h: Harness, n: number, customerId: number | null): Promise<string> {
  const guest = h.client()
  await guest.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const r = await guest.call(
    "shop/checkout/reserve",
    { paymentMethod: "bank", email: `transfer-${n}@example.com` },
    { "idempotency-key": `transfer-key-000${n}` },
  )
  const reservation = r.json.reservation as string
  h.run(
    "UPDATE checkout_reservations SET snapshot = json_set(snapshot, '$.customerId', ?) WHERE public_id = ?",
    customerId,
    reservation,
  )
  return reservation
}

describe("pending transfers under a customers policy", () => {
  it("hides the e-mail of reservations whose customer is outside the policy or a guest", async () => {
    const h = await commerceHarness(closers)
    const crm = await createAdminUser(h.sqlite.write, {
      email: "transfer-crm@example.com",
      password: "transfer-crm-123",
      role: { code: "transfer_crm", permissions: ["orders:read"] },
      now: NOW,
    })
    h.run(
      `INSERT INTO access_policies
         (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
       VALUES ('pol_transfer_crm', 'test', NULL, ?, 'customers', ?, 1, ?, ?)`,
      crm.id,
      JSON.stringify({ assigned_to: crm.id }),
      NOW,
      NOW,
    )
    const customer = (publicId: string, assigned: number | null) =>
      h.run(
        `INSERT INTO customers (public_id, email, email_normalized, source, assigned_admin_id, created_at, updated_at)
         VALUES (?, ?, ?, 'checkout', ?, ?, ?)`,
        publicId,
        `${publicId}@example.com`,
        `${publicId}@example.com`,
        assigned,
        NOW,
        NOW,
      )
    const mine = await reserve(h, 1, customer("cus_mine", crm.id))
    const other = await reserve(h, 2, customer("cus_other", null))
    const guest = await reserve(h, 3, null)

    await admin(h)
    const client = h.client()
    await client.call("admin/auth/login", {
      email: "transfer-crm@example.com",
      password: "transfer-crm-123",
    })
    const res = await client.call("admin/payments/pendingTransfers")
    expect(res.status).toBe(200)
    const emails = Object.fromEntries(
      (res.json.items as { id: string; email: string | null }[]).map((i) => [i.id, i.email]),
    )
    expect(emails).toEqual({
      [mine]: "transfer-1@example.com",
      [other]: null,
      // a guest has no customer inside the policy, so a restricted admin does not see the e-mail
      [guest]: null,
    })
  })
})
