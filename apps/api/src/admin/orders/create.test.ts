import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, type Harness, NOW } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const address = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }

async function customer(a: Awaited<ReturnType<typeof admin>>) {
  const r = await a.call("admin/customers/create", { email: "phone@example.com" })
  expect(r.status).toBe(200)
  return r.json.id as string
}

const body = (h: Harness, customerId: string, extra: Record<string, unknown> = {}) => ({
  idempotencyKey: "manual-order-0001",
  customer: customerId,
  lines: [{ variant: h.variant, quantity: 2 }],
  shippingAddress: address,
  paymentMethod: "bank",
  ...extra,
})

async function scopedAdmin(h: Harness, condition: Record<string, unknown>) {
  await createAdminUser(h.sqlite.write, {
    email: "scoped@example.com",
    password: "scoped-password-123",
    role: { code: "scoped", permissions: ["orders:read", "orders:write", "customers:read"] },
    now: NOW,
  })
  const id = h.one<number>("SELECT id FROM admin_users WHERE email = 'scoped@example.com'")
  h.run(
    `INSERT INTO access_policies
       (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
     VALUES ('pol_scoped_000001', 'test', NULL, ?, 'orders', ?, 1, ?, ?)`,
    id,
    JSON.stringify(condition),
    NOW,
    NOW,
  )
  const c = h.client()
  await c.call("admin/auth/login", { email: "scoped@example.com", password: "scoped-password-123" })
  return c
}

describe("admin manual orders", () => {
  it("offers only manual payment methods", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const r = await a.call("admin/orders/createOptions")
    expect(r.status).toBe(200)
    expect(r.json.paymentMethods).toEqual([
      { code: "cod", name: "cod", settlesOnConfirm: true, fee: 0 },
      { code: "bank", name: "bank", settlesOnConfirm: false, fee: 0 },
    ])
  })

  it("a bank transfer order reserves stock, waits for the transfer and replays by key", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const first = await a.call("admin/orders/create", body(h, id))
    expect(first.status).toBe(200)
    expect(first.json.order).toBeNull()
    expect(first.json.totals).toEqual({ currency: "USD", gross: 2000 })
    expect(first.json.instructions.reference).toBe(first.json.reservation.slice(4))
    const again = await a.call("admin/orders/create", body(h, id))
    expect(again.json).toEqual(first.json)
    expect(h.one<number>("SELECT count(*) FROM checkout_reservations")).toBe(1)
    expect(h.one<string>("SELECT source FROM checkout_reservations")).toBe("admin")
    expect(h.one<number>("SELECT reserved FROM stock_levels")).toBe(2)
    expect(h.one<number>("SELECT count(*) FROM payments")).toBe(0)
    expect(h.one<number>("SELECT count(*) FROM audit_log WHERE action = 'orders:create'")).toBe(1)

    const pending = await a.call("admin/payments/pendingTransfers")
    expect(pending.json.items.map((i: { id: string }) => i.id)).toEqual([first.json.reservation])
    const other = await a.call("admin/orders/create", body(h, id, { paymentMethod: "cod" }))
    expect(other.status).toBe(409)
  })

  it("cash on delivery places the order awaiting payment for the chosen customer", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const r = await a.call("admin/orders/create", body(h, id, { paymentMethod: "cod" }))
    expect(r.status).toBe(200)
    expect(r.json.order.number).toBeTruthy()
    expect(r.json.instructions).toBeNull()
    expect(h.one<string>("SELECT payment_status FROM orders")).toBe("awaiting")
    expect(h.one<number>("SELECT total_gross FROM orders")).toBe(2000)
    expect(
      h.one<string>("SELECT c.public_id FROM orders o JOIN customers c ON c.id = o.customer_id"),
    ).toBe(id)
    expect(h.one<number>("SELECT count(*) FROM payments")).toBe(0)
  })

  it("refuses card methods, unknown variants and too much stock without writing an order", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const card = await a.call("admin/orders/create", body(h, id, { paymentMethod: "card" }))
    expect(card.status).toBe(400)
    const missing = await a.call(
      "admin/orders/create",
      body(h, id, {
        idempotencyKey: "manual-order-0002",
        lines: [{ variant: "var_nope", quantity: 1 }],
      }),
    )
    expect(missing.status).toBe(404)
    const short = await a.call(
      "admin/orders/create",
      body(h, id, {
        idempotencyKey: "manual-order-0003",
        lines: [{ variant: h.variant, quantity: 6 }],
      }),
    )
    expect(short.status).toBe(409)
    expect(h.one<number>("SELECT count(*) FROM checkout_reservations")).toBe(0)
    expect((await h.client().call("admin/orders/create", body(h, id))).status).toBe(401)
  })

  it("binds a manual order to the customer's single approved company", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const customerId = h.one<number>("SELECT id FROM customers WHERE public_id = ?", id)
    const companyId = h.run(
      `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
       VALUES ('com_manual', 'Manual Co', 'approved', 0, ?, ?)`,
      NOW,
      NOW,
    )
    h.run(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES ('cmb_manual', ?, ?, 'buyer', ?, ?)`,
      companyId,
      customerId,
      NOW,
      NOW,
    )
    const r = await a.call("admin/orders/create", body(h, id, { paymentMethod: "cod" }))
    expect(r.status).toBe(200)
    expect(h.one<number>("SELECT company_id FROM orders")).toBe(companyId)
  })

  it("refuses a manual order when the company role lacks the order ability", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const customerId = h.one<number>("SELECT id FROM customers WHERE public_id = ?", id)
    const companyId = h.run(
      `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
       VALUES ('com_viewer', 'Viewer Co', 'approved', 0, ?, ?)`,
      NOW,
      NOW,
    )
    h.run(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES ('cmb_viewer', ?, ?, 'viewer', ?, ?)`,
      companyId,
      customerId,
      NOW,
      NOW,
    )
    const r = await a.call(
      "admin/orders/create",
      body(h, id, { paymentMethod: "cod", company: "com_viewer" }),
    )
    expect(r.status).toBe(403)
    expect(r.json).toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })
    expect(h.one<number>("SELECT count(*) FROM checkout_reservations")).toBe(0)
    // without a chosen company the viewer membership does not bind, so the order is personal
    const personal = await a.call(
      "admin/orders/create",
      body(h, id, { paymentMethod: "cod", idempotencyKey: "manual-order-0002" }),
    )
    expect(personal.status).toBe(200)
  })

  it("refuses an order outside the admin's orders policy", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const scoped = await scopedAdmin(h, { shipping_region: "XX" })
    const outside = await scoped.call("admin/orders/create", body(h, id))
    expect(outside.status).toBe(403)
    const inside = await scoped.call(
      "admin/orders/create",
      body(h, id, {
        idempotencyKey: "manual-order-0004",
        shippingAddress: { ...address, region: "XX" },
      }),
    )
    expect(inside.status).toBe(200)
  })

  it("checks a company-scoped orders policy against the customer's company", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const companyId = h.run(
      `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
       VALUES ('com_scope', 'Scope Co', 'approved', 0, ?, ?)`,
      NOW,
      NOW,
    )
    h.run(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES ('cmb_scope', ?, (SELECT id FROM customers WHERE public_id = ?), 'buyer', ?, ?)`,
      companyId,
      id,
      NOW,
      NOW,
    )
    const scoped = await scopedAdmin(h, { company_id: companyId })
    const r = await scoped.call("admin/orders/create", body(h, id, { paymentMethod: "cod" }))
    expect(r.status).toBe(200)
  })
})
