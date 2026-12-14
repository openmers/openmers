import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness, signedIn } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

function addMembership(
  h: Harness,
  customerId: number,
  status: string,
  role: string,
  key = `${customerId}_${status}_${role}`,
) {
  const publicId = `com_checkout_${key}`
  const companyId = h.run(
    `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
     VALUES (?, 'Member Co', ?, 0, ?, ?)`,
    publicId,
    status,
    h.clock.now,
    h.clock.now,
  )
  h.run(
    `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    `cmb_checkout_${key}`,
    companyId,
    customerId,
    role,
    h.clock.now,
    h.clock.now,
  )
  return { companyId, publicId }
}

async function member(h: Harness, email: string, status: string, role: string) {
  const c = await signedIn(h, email)
  const customerId = h.one<number>("SELECT id FROM customers WHERE email = ?", email)
  const { companyId } = addMembership(h, customerId, status, role)
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  return { c, customerId, companyId }
}

describe("checkout company binding", () => {
  it("writes orders.company_id for an approved member's order", async () => {
    const h = await commerceHarness(closers)
    const { c, companyId } = await member(h, "company@example.com", "approved", "buyer")
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": "company-key-0001" },
    )
    expect(r.status).toBe(200)
    expect(r.json.next).toMatchObject({ kind: "placed" })
    expect(h.one<number>("SELECT company_id FROM orders")).toBe(companyId)
  })

  it("refuses a suspended company and places no order", async () => {
    const h = await commerceHarness(closers)
    const { c } = await member(h, "suspended@example.com", "suspended", "buyer")
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": "company-key-0002" },
    )
    expect(r.status).toBe(403)
    expect(r.json).toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("leaves a non-member's order without a company", async () => {
    const h = await commerceHarness(closers)
    const c = await signedIn(h, "personal@example.com")
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": "company-key-0003" },
    )
    expect(r.status).toBe(200)
    expect(h.one<number | null>("SELECT company_id FROM orders")).toBeNull()
  })

  it("refuses a foreign company and a guest's company id", async () => {
    const h = await commerceHarness(closers)
    const { c } = await member(h, "foreign@example.com", "approved", "buyer")
    const other = h.run(
      `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
       VALUES ('com_other', 'Other Co', 'approved', 0, ?, ?)`,
      h.clock.now,
      h.clock.now,
    )
    expect(other).toBeGreaterThan(0)
    const foreign = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", company: "com_other" },
      { "idempotency-key": "company-key-0004" },
    )
    expect(foreign.status).toBe(403)
    expect(foreign.json).toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)

    const guest = h.client()
    await guest.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const guestOrder = await guest.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", email: "guest@example.com", company: "com_other" },
      { "idempotency-key": "company-key-0005" },
    )
    expect(guestOrder.status).toBe(403)
    expect(guestOrder.json).toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })
})

describe("checkout company choice with multiple memberships", () => {
  async function multi(h: Harness, email: string) {
    const c = await signedIn(h, email)
    const customerId = h.one<number>("SELECT id FROM customers WHERE email = ?", email)
    const first = addMembership(h, customerId, "approved", "buyer", `${customerId}_first`)
    const second = addMembership(h, customerId, "suspended", "buyer", `${customerId}_second`)
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    return { c, customerId, first, second }
  }

  it("requires a company id when the customer has 2+ memberships", async () => {
    const h = await commerceHarness(closers)
    const { c } = await multi(h, "two@example.com")
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": "multi-key-0001" },
    )
    expect(r.status).toBe(400)
    expect(r.json).toMatchObject({ code: "INVALID_INPUT", message: "company required" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("refuses a company id the customer does not belong to", async () => {
    const h = await commerceHarness(closers)
    const { c } = await multi(h, "multi-foreign@example.com")
    h.run(
      `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
       VALUES ('com_foreign', 'Foreign Co', 'approved', 0, ?, ?)`,
      h.clock.now,
      h.clock.now,
    )
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", company: "com_foreign" },
      { "idempotency-key": "multi-key-0002" },
    )
    expect(r.status).toBe(403)
    expect(r.json).toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("refuses the chosen company when it is suspended", async () => {
    const h = await commerceHarness(closers)
    const { c, second } = await multi(h, "multi-suspended@example.com")
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", company: second.publicId },
      { "idempotency-key": "multi-key-0003" },
    )
    expect(r.status).toBe(403)
    expect(r.json).toMatchObject({ code: "COMPANY_ORDER_NOT_ALLOWED" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("binds the order to the chosen approved company", async () => {
    const h = await commerceHarness(closers)
    const { c, first } = await multi(h, "multi-approved@example.com")
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", company: first.publicId },
      { "idempotency-key": "multi-key-0004" },
    )
    expect(r.status).toBe(200)
    expect(h.one<number>("SELECT company_id FROM orders")).toBe(first.companyId)
  })
})
