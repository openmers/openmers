import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, NOW } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const address = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }

async function placed(extra: Record<string, unknown> = {}) {
  const h = await commerceHarness(closers)
  const a = await admin(h)
  const customer = await a.call("admin/customers/create", { email: "buyer@example.com" })
  const created = await a.call("admin/orders/create", {
    idempotencyKey: "manual-order-buyer-0001",
    customer: customer.json.id,
    lines: [{ variant: h.variant, quantity: 1 }],
    shippingAddress: address,
    paymentMethod: "cod",
    ...extra,
  })
  expect(created.status).toBe(200)
  return { h, a, customer: customer.json.id as string, order: created.json.order.id as string }
}

describe("admin order buyer", () => {
  it("tells who bought it, where it goes and how", async () => {
    const { h, a, customer, order } = await placed()
    h.run("UPDATE orders SET billing_address = shipping_address")
    h.run(
      `INSERT INTO order_shipping_lines (order_id, method_name, amount)
       SELECT id, 'Express', 0 FROM orders`,
    )
    const { json } = await a.call("admin/orders/get", { id: order })
    expect(json.order.buyer).toMatchObject({
      customerId: customer,
      email: "buyer@example.com",
      shippingAddress: address,
      billingAddress: null,
    })
    expect(json.order.buyer.shippingMethod).toBe("Express")
  })

  it("names the promotions behind the discount", async () => {
    const { h, a, order } = await placed()
    h.run(`INSERT INTO order_adjustments (order_id, source, amount, target, description)
      SELECT id, 'promotion', 300, 'order', 'Summer' FROM orders`)
    h.run(`INSERT INTO order_adjustments (order_id, source, amount, target, description)
      SELECT id, 'promotion', 200, 'order', 'Summer' FROM orders`)
    h.run(`INSERT INTO order_adjustments (order_id, source, amount, target)
      SELECT id, 'manual', 100, 'order' FROM orders`)
    const { json } = await a.call("admin/orders/get", { id: order })
    expect(json.order.discounts).toEqual([
      { name: "Summer", couponCode: null, amount: 500 },
      { name: null, couponCode: null, amount: 100 },
    ])
  })

  it("keeps a different billing address", async () => {
    const { a, order } = await placed({ billingAddress: { ...address, city: "Chicago" } })
    const { json } = await a.call("admin/orders/get", { id: order })
    expect(json.order.buyer.billingAddress).toMatchObject({ city: "Chicago" })
  })

  it("leaves the e-mail out for an admin who may not read personal data", async () => {
    const { h, order } = await placed()
    await createAdminUser(h.sqlite.write, {
      email: "packer@example.com",
      password: "packer-password-123",
      role: { code: "packer", permissions: ["orders:read"] },
      now: NOW,
    })
    const c = h.client()
    await c.call("admin/auth/login", {
      email: "packer@example.com",
      password: "packer-password-123",
    })
    const { json } = await c.call("admin/orders/get", { id: order })
    expect(json.order.buyer.email).toBeNull()
    expect(json.order.buyer.shippingAddress).toMatchObject(address)
  })
})

describe("admin order shipping address", () => {
  const set = (a: Awaited<ReturnType<typeof placed>>["a"], id: string, next: object) =>
    a.call("admin/orders/setShippingAddress", { id, address: { ...address, ...next } })

  it("corrects the address, keeps the amounts and audits only the field names", async () => {
    const { h, a, order } = await placed()
    const total = h.one<number>("SELECT total_gross FROM orders")
    const next = { addressLine1: "2 Oak Ave", region: "WI", firstName: "Ada", lastName: "Stone" }
    expect((await set(a, order, next)).status).toBe(200)

    const { json } = await a.call("admin/orders/get", { id: order })
    expect(json.order.buyer.shippingAddress).toMatchObject(next)
    expect(h.one<string>("SELECT shipping_region FROM orders")).toBe("WI")
    expect(h.one<number>("SELECT total_gross FROM orders")).toBe(total)
    const audit = h.one<string>(
      `SELECT "after" FROM audit_log WHERE "after" LIKE '%shippingAddressFields%'`,
    )
    expect(audit).toContain("addressLine1")
    expect(audit).not.toContain("Oak")
    const list = await a.call("admin/orders/list", {})
    expect(list.json.items[0].buyer).toBe("Ada Stone")
  })

  it("refuses another country, a shipped order and an unknown order", async () => {
    const { h, a, order } = await placed()
    expect((await set(a, order, { country: "CA" })).status).toBe(400)
    expect((await set(a, "ord_missing", {})).status).toBe(404)
    h.run("UPDATE orders SET fulfillment_status = 'fulfilled'")
    expect((await set(a, order, { city: "Chicago" })).status).toBe(409)
    expect(h.one<string>("SELECT shipping_address FROM orders")).toContain("Springfield")
  })
})
