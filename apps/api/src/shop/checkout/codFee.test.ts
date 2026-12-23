import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function guest(prepare: (h: Awaited<ReturnType<typeof commerceHarness>>) => void) {
  const h = await commerceHarness(closers)
  prepare(h)
  const c = h.client()
  const buy = async (quantity: number) => {
    await c.call("shop/cart/addLine", { variant: h.variant, quantity })
    await c.call("shop/cart/setAddress", {
      shipping: { addressLine1: "1 Main St", city: "Springfield", country: "US", region: "IL" },
      email: "door@example.com",
    })
    return (await c.call("shop/cart/get", {})).json.cart
  }
  const place = (paymentMethod: string, total?: number) =>
    c.call(
      "shop/checkout/reserve",
      { paymentMethod, total },
      { "idempotency-key": `door-${paymentMethod}-${total ?? 0}` },
    )
  return { h, buy, place }
}

describe("cash on delivery fee", () => {
  const withFee = (h: Awaited<ReturnType<typeof commerceHarness>>) =>
    h.run(`UPDATE payment_methods SET handler_args = '{"fee":500}' WHERE code = 'cod'`)

  it("is shown next to the method and added to the order", async () => {
    const t = await guest(withFee)
    const cart = await t.buy(1)
    const fees = Object.fromEntries(
      cart.paymentMethods.map((m: { code: string; fee: number }) => [m.code, m.fee]),
    )
    expect(fees).toMatchObject({ cod: 500, bank: 0 })
    // the page sends the total it showed, without the fee
    expect((await t.place("cod", cart.totals.gross)).status).toBe(200)
    expect(t.h.one<number>("SELECT total_gross FROM orders")).toBe(cart.totals.gross + 500)
    expect(t.h.one<number>("SELECT shipping_total FROM orders")).toBe(500)
    expect(t.h.one<number>("SELECT payment_fee FROM orders")).toBe(500)
  })

  it("is not offered in a currency the fee is not in", async () => {
    const t = await guest((h) => {
      withFee(h)
      h.run(`UPDATE channels SET default_currency = 'EUR', currencies = '["EUR","USD"]'`)
    })
    await t.buy(1)
    t.h.run("UPDATE carts SET currency = 'USD'")
    expect((await t.place("cod")).status).toBe(400)
    expect((await t.place("bank")).status).toBe(200)
  })
})

describe("backorder", () => {
  it("sells below zero down to the floor", async () => {
    const reserved = "SELECT reserved - on_hand FROM stock_levels"
    const none = await guest(() => {})
    await none.buy(7)
    expect((await none.place("cod")).json.code).toBe("INSUFFICIENT_STOCK")

    const low = await guest((h) =>
      h.run("UPDATE product_variants SET allow_backorder = 1, backorder_floor = -1"),
    )
    await low.buy(7)
    expect((await low.place("cod")).json.code).toBe("INSUFFICIENT_STOCK")

    const open = await guest((h) => h.run("UPDATE product_variants SET allow_backorder = 1"))
    await open.buy(7)
    expect((await open.place("cod")).status).toBe(200)
    expect(open.h.one(reserved)).toBe(2)
  })
})
