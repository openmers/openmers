import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("admin manual order with nothing due", () => {
  it("a zero-total bank transfer order is placed at once, without transfer instructions", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const customer = await a.call("admin/customers/create", { email: "free@example.com" })
    h.run("UPDATE prices SET amount = 0")
    const r = await a.call("admin/orders/create", {
      idempotencyKey: "manual-order-free1",
      customer: customer.json.id,
      lines: [{ variant: h.variant, quantity: 1 }],
      shippingAddress: {
        addressLine1: "1 Main St",
        city: "Springfield",
        country: "US",
        region: "IL",
      },
      paymentMethod: "bank",
    })
    expect(r.status).toBe(200)
    expect(r.json.totals.gross).toBe(0)
    expect(r.json.order.number).toBeTruthy()
    expect(r.json.instructions).toBeNull()
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(1)
    expect(h.one<number>("SELECT count(*) FROM payments")).toBe(0)
  })

  it("adds the cash on delivery fee, but not to an order with nothing due", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    h.run(`UPDATE payment_methods SET handler_args = '{"fee":500}' WHERE code = 'cod'`)
    const customer = await a.call("admin/customers/create", { email: "door@example.com" })
    const gross = async (paymentMethod: string) => {
      const r = await a.call("admin/orders/create", {
        idempotencyKey: `manual-order-${crypto.randomUUID()}`,
        customer: customer.json.id,
        lines: [{ variant: h.variant, quantity: 1 }],
        shippingAddress: {
          addressLine1: "1 Main St",
          city: "Springfield",
          country: "US",
          region: "IL",
        },
        paymentMethod,
      })
      expect(r.status).toBe(200)
      return r.json.totals.gross
    }
    expect(await gross("cod")).toBe((await gross("bank")) + 500)
    h.run("UPDATE prices SET amount = 0")
    expect(await gross("cod")).toBe(0)
  })
})
