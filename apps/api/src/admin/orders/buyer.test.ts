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
