import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, type Harness, signedIn } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** Approved buyer membership in a company whose contract list prices the variant at `amount`. */
function pricedCompany(h: Harness, customerId: number, key: string, amount: number) {
  const priceListId = h.run(
    `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority,
       includes_tax, created_at, updated_at)
     VALUES (?, 'Company', (SELECT id FROM channels LIMIT 1), 'USD', 'contract', 0, 0, ?, ?)`,
    `pl_${key}`,
    h.clock.now,
    h.clock.now,
  )
  h.run(
    `INSERT INTO prices (price_list_id, variant_id, min_qty, amount, currency, created_at, updated_at)
     VALUES (?, (SELECT id FROM product_variants WHERE public_id = ?), 1, ?, 'USD', ?, ?)`,
    priceListId,
    h.variant,
    amount,
    h.clock.now,
    h.clock.now,
  )
  const publicId = `com_${key}`
  const companyId = h.run(
    `INSERT INTO companies (public_id, name, status, price_list_id, version, created_at, updated_at)
     VALUES (?, ?, 'approved', ?, 0, ?, ?)`,
    publicId,
    key,
    priceListId,
    h.clock.now,
    h.clock.now,
  )
  h.run(
    `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
     VALUES (?, ?, ?, 'buyer', ?, ?)`,
    `cmb_${key}`,
    companyId,
    customerId,
    h.clock.now,
    h.clock.now,
  )
  return publicId
}

async function twoCompanies(h: Harness) {
  const email = "two-lists@example.com"
  const c = await signedIn(h, email)
  const customerId = h.one<number>("SELECT id FROM customers WHERE email = ?", email)
  const a = pricedCompany(h, customerId, "a", 900)
  const b = pricedCompany(h, customerId, "b", 1100)
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  return { c, a, b }
}

describe("checkout total with two companies on different price lists", () => {
  it("prices the cart per chosen company; the plain cart gets no company list", async () => {
    const h = await commerceHarness(closers)
    const { c, a, b } = await twoCompanies(h)
    const plain = (await c.call("shop/cart/get")).json.cart.totals.gross
    const forA = await c.call("shop/checkout/cart", { company: a })
    const forB = await c.call("shop/checkout/cart", { company: b })
    expect(forA.status).toBe(200)
    expect(forA.json.cart.lines[0]).toMatchObject({ unitPrice: 900 })
    expect(forB.json.cart.lines[0]).toMatchObject({ unitPrice: 1100 })
    expect(new Set([plain, forA.json.cart.totals.gross, forB.json.cart.totals.gross]).size).toBe(3)
  })

  it("refuses a shown total the chosen company does not charge", async () => {
    const h = await commerceHarness(closers)
    const { c, a } = await twoCompanies(h)
    const plain = (await c.call("shop/cart/get")).json.cart.totals.gross
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", company: a, total: plain },
      { "idempotency-key": "two-lists-0001" },
    )
    expect(r.status).toBe(409)
    expect(r.json).toMatchObject({ code: "CART_CHANGED" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(0)
  })

  it("charges exactly the total shown for the chosen company", async () => {
    const h = await commerceHarness(closers)
    const { c, b } = await twoCompanies(h)
    const shown = (await c.call("shop/checkout/cart", { company: b })).json.cart.totals.gross
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", company: b, total: shown },
      { "idempotency-key": "two-lists-0002" },
    )
    expect(r.status).toBe(200)
    expect(h.one<number>("SELECT total_gross FROM orders")).toBe(shown)
  })

  it("refuses a company the customer does not belong to", async () => {
    const h = await commerceHarness(closers)
    const { c } = await twoCompanies(h)
    const r = await c.call("shop/checkout/cart", { company: "com_foreign" })
    expect(r.status).toBe(403)
  })
})
