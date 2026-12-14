import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, type Harness, NOW } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const address = { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" }

function addCompany(
  h: Harness,
  customerId: number,
  publicId: string,
  status: string,
  role: string,
) {
  const companyId = h.run(
    `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
     VALUES (?, ?, ?, 0, ?, ?)`,
    publicId,
    publicId,
    status,
    NOW,
    NOW,
  )
  h.run(
    `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    `cmb_${publicId}`,
    companyId,
    customerId,
    role,
    NOW,
    NOW,
  )
  return companyId
}

const body = (h: Harness, customerId: string, extra: Record<string, unknown> = {}) => ({
  idempotencyKey: "manual-order-company-0001",
  customer: customerId,
  lines: [{ variant: h.variant, quantity: 2 }],
  shippingAddress: address,
  paymentMethod: "cod",
  ...extra,
})

describe("admin manual order company choice", () => {
  it("requires a company for a customer with 2+ memberships and binds the chosen one", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const created = await a.call("admin/customers/create", { email: "phone@example.com" })
    expect(created.status).toBe(200)
    const id = created.json.id as string
    const customerId = h.one<number>("SELECT id FROM customers WHERE public_id = ?", id)
    const one = addCompany(h, customerId, "com_multi_one", "approved", "buyer")
    const two = addCompany(h, customerId, "com_multi_two", "suspended", "buyer")

    const missing = await a.call(
      "admin/orders/create",
      body(h, id, { idempotencyKey: "company-key-missing" }),
    )
    expect(missing.status).toBe(400)
    expect(missing.json).toMatchObject({ code: "INVALID_INPUT", message: "company required" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)

    const foreign = await a.call(
      "admin/orders/create",
      body(h, id, { idempotencyKey: "company-key-foreign", company: "com_foreign" }),
    )
    expect(foreign.status).toBe(403)
    expect(foreign.json).toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })

    const suspended = await a.call(
      "admin/orders/create",
      body(h, id, { idempotencyKey: "company-key-suspended", company: "com_multi_two" }),
    )
    expect(suspended.status).toBe(403)
    expect(suspended.json).toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)

    const approved = await a.call(
      "admin/orders/create",
      body(h, id, { idempotencyKey: "company-key-approved", company: "com_multi_one" }),
    )
    expect(approved.status).toBe(200)
    expect(h.one<number>("SELECT company_id FROM orders")).toBe(one)
    expect(two).not.toBe(one)
  })
})
