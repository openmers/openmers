import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import {
  admin,
  commerceHarness,
  type Harness,
  NOW,
  paidEvent,
  WEBHOOK_SECRET,
} from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** A bank-transfer reservation with a refused card capture, so it is also a mismatch row. */
async function reserve(h: Harness, n: number): Promise<string> {
  const guest = h.client()
  await guest.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const r = await guest.call(
    "shop/checkout/reserve",
    { paymentMethod: "bank", email: `scoped-${n}@example.com` },
    { "idempotency-key": `scoped-key-000${n}` },
  )
  const reservation = r.json.reservation as string
  const sent = await h.webhook(
    "card",
    await h.fake.request(paidEvent(reservation, 1000), WEBHOOK_SECRET),
  )
  expect(sent.status).toBe(409)
  return reservation
}

async function scopedAdmin(h: Harness, condition: Record<string, unknown>) {
  const created = await createAdminUser(h.sqlite.write, {
    email: "scoped-orders@example.com",
    password: "scoped-orders-123",
    role: { code: "scoped_orders", permissions: ["orders:read", "orders:write"] },
    now: NOW,
  })
  h.run(
    `INSERT INTO access_policies
       (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
     VALUES ('pol_scoped_000001', 'test', NULL, ?, 'orders', ?, 1, ?, ?)`,
    created.id,
    JSON.stringify(condition),
    NOW,
    NOW,
  )
  const scoped = h.client()
  await scoped.call("admin/auth/login", {
    email: "scoped-orders@example.com",
    password: "scoped-orders-123",
  })
  return scoped
}

describe("payment routes under an orders policy", () => {
  it("matches each reservation against the policy like the order it will become", async () => {
    const h = await commerceHarness(closers)
    const inRegion = await reserve(h, 1)
    const outside = await reserve(h, 2)
    h.run(
      `UPDATE checkout_reservations
         SET snapshot = json_set(snapshot, '$.addresses.shipping', json('{"region":"XX"}'))
       WHERE public_id = ?`,
      inRegion,
    )
    await admin(h)
    const scoped = await scopedAdmin(h, { shipping_region: "XX" })

    const pending = await scoped.call("admin/payments/pendingTransfers")
    expect(pending.json.items.map((i: { id: string }) => i.id)).toEqual([inRegion])
    const mismatches = await scoped.call("admin/payments/methodMismatches")
    expect(mismatches.json.items.map((i: { reservation: string }) => i.reservation)).toEqual([
      inRegion,
    ])
    const hidden = await scoped.call("admin/payments/confirmTransfer", { reservation: outside })
    expect(hidden.status).toBe(404)
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)

    const confirmed = await scoped.call("admin/payments/confirmTransfer", { reservation: inRegion })
    expect(confirmed.status).toBe(200)
    expect(h.one<string>("SELECT shipping_region FROM orders")).toBe("XX")
  })

  it("an assigned_to policy sees no reservation: none is assigned yet", async () => {
    const h = await commerceHarness(closers)
    const reservation = await reserve(h, 3)
    await admin(h)
    const owner = h.one<number>("SELECT id FROM admin_users ORDER BY id LIMIT 1")
    const scoped = await scopedAdmin(h, { assigned_to: owner })

    expect((await scoped.call("admin/payments/pendingTransfers")).json.items).toEqual([])
    expect((await scoped.call("admin/payments/methodMismatches")).json.items).toEqual([])
    expect((await scoped.call("admin/payments/confirmTransfer", { reservation })).status).toBe(404)
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })
})
