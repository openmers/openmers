import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, type Harness } from "../../shop/checkout/testHarness"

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

describe("admin manual orders billing address", () => {
  it("stores the billing address on the order when provided", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const billingAddress = {
      addressLine1: "2 Billing Ave",
      city: "Chicago",
      country: "US",
      region: "IL",
    }
    const r = await a.call(
      "admin/orders/create",
      body(h, id, { paymentMethod: "cod", billingAddress }),
    )
    expect(r.status).toBe(200)
    const stored = h.one<string>(
      "SELECT billing_address FROM orders WHERE public_id = ?",
      r.json.order.id,
    )
    expect(JSON.parse(stored)).toMatchObject(billingAddress)
  })

  it("stores null billing address when omitted", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const id = await customer(a)
    const r = await a.call("admin/orders/create", body(h, id, { paymentMethod: "cod" }))
    expect(r.status).toBe(200)
    const stored = h.one<string | null>(
      "SELECT billing_address FROM orders WHERE public_id = ?",
      r.json.order.id,
    )
    expect(stored).toBeNull()
  })
})
