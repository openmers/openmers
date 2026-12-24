import { remindDuePayments } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, signedIn } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const DAY = 86_400_000

async function setup(terms: number | null) {
  const h = await commerceHarness(closers)
  h.run(
    `INSERT INTO payment_methods (position, code, name, handler_code, handler_args, enabled, created_at, updated_at)
     SELECT 9, 'invoice', 'Pay by invoice', 'payByInvoice', '{}', 1, 0, 0`,
  )
  h.run(`INSERT INTO payment_method_channels (payment_method_id, channel_id, created_at)
    SELECT id, 1, 0 FROM payment_methods WHERE code = 'invoice'`)
  h.commerce.invalidate?.()
  const c = await signedIn(h, "buyer@example.com")
  const company = h.run(
    `INSERT INTO companies (public_id, name, status, payment_terms_days, version, created_at, updated_at)
     VALUES ('com_terms', 'Terms Co', 'approved', ?, 0, 0, 0)`,
    terms,
  )
  h.run(
    `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
     SELECT 'cmb_terms', ?, id, 'admin', 0, 0 FROM customers WHERE email = 'buyer@example.com'`,
    company,
  )
  const order = async (key: string) => {
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    return c.call(
      "shop/checkout/reserve",
      { paymentMethod: "invoice" },
      { "idempotency-key": `invoice-order-${key}` },
    )
  }
  const offered = async () =>
    (await c.call("shop/checkout/cart", { company: "com_terms" })).json.cart.paymentMethods.map(
      (m: { code: string }) => m.code,
    )
  return { h, c, order, offered }
}

describe("paying later by invoice", () => {
  it("places the order unpaid with a due date, reminds twice and then stops offering it", async () => {
    const { h, order, offered, c } = await setup(30)
    const placed = await order("0001")
    expect(placed.json.next).toEqual({ kind: "placed" })
    const due = h.clock.now + 30 * DAY
    expect(
      h.sqlite.write.prepare("SELECT payment_status, payment_due_at FROM orders").get(),
    ).toEqual({ payment_status: "awaiting", payment_due_at: due })
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    expect(await offered()).toContain("invoice")

    const events = () =>
      h.one<number>("SELECT count(*) FROM outbox WHERE event = 'order.payment_due'")
    expect(await remindDuePayments(h.platform, due - 4 * DAY)).toBe(0)
    expect(await remindDuePayments(h.platform, due - 2 * DAY)).toBe(1)
    expect(await remindDuePayments(h.platform, due - DAY)).toBe(0)
    expect(events()).toBe(1)
    h.run("UPDATE outbox SET status = 'sent' WHERE event = 'order.payment_due'")
    expect(await remindDuePayments(h.platform, due + 1)).toBe(1)
    expect(await remindDuePayments(h.platform, due + DAY)).toBe(0)
    expect(events()).toBe(2)

    h.run("UPDATE orders SET payment_due_at = ?", h.clock.now - 1)
    expect(await offered()).not.toContain("invoice")
    expect((await order("0002")).status).toBe(400)
    h.run("UPDATE orders SET payment_status = 'paid'")
    expect(await offered()).toContain("invoice")
  })

  it("stops at the company's credit limit until something is paid", async () => {
    const { h, c, order, offered } = await setup(30)
    const price = (await (async () => {
      await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
      return (await c.call("shop/cart/get")).json.cart.totals.gross
    })()) as number
    h.run("UPDATE companies SET credit_limit = ?, credit_currency = 'USD'", price * 3 - 1)
    // the cart holds one piece already, `order` adds another
    expect((await order("0005")).status).toBe(200)
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    expect(await offered()).not.toContain("invoice")
    expect((await order("0006")).status).toBe(400)
    h.run("UPDATE companies SET credit_limit = ?", price * 4)
    expect(await offered()).toContain("invoice")
    h.run("UPDATE companies SET credit_currency = 'EUR'")
    expect(await offered()).not.toContain("invoice")
  })

  it("is not for a company without terms, nor for a shopper without a company", async () => {
    const { h, c, order, offered } = await setup(null)
    expect((await order("0003")).status).toBe(400)
    expect(await offered()).not.toContain("invoice")
    const guest = h.client()
    await guest.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const cart = (await guest.call("shop/cart/get")).json.cart
    expect(cart.paymentMethods.map((m: { code: string }) => m.code)).not.toContain("invoice")
    // another way of paying has no due date
    const cod = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod" },
      { "idempotency-key": "invoice-order-0004" },
    )
    expect(cod.status).toBe(200)
    expect(h.one("SELECT payment_due_at FROM orders")).toBeNull()
  })
})
