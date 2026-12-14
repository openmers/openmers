import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness, signedIn } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

function addMembership(h: Harness, customerId: number, status: string, role: string) {
  const companyId = h.run(
    `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
     VALUES (?, 'Member Co', ?, 0, ?, ?)`,
    `com_checkout_${customerId}_${status}_${role}`,
    status,
    h.clock.now,
    h.clock.now,
  )
  h.run(
    `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    `cmb_checkout_${customerId}_${status}_${role}`,
    companyId,
    customerId,
    role,
    h.clock.now,
    h.clock.now,
  )
  return companyId
}

async function member(h: Harness, email: string, status: string, role: string) {
  const c = await signedIn(h, email)
  const customerId = h.one<number>("SELECT id FROM customers WHERE email = ?", email)
  const companyId = addMembership(h, customerId, status, role)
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
})
