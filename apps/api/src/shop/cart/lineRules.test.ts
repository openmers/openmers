import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("shop cart line of a product that left the catalog", () => {
  for (const [label, gone] of [
    ["archived product", "UPDATE products SET status = 'archived'"],
    ["deleted variant", "UPDATE product_variants SET deleted_at = 1"],
  ] as const) {
    it(`${label}: can be decreased and removed, not increased`, async () => {
      const h = await commerceHarness(closers)
      const c = h.client()
      const added = await c.call("shop/cart/addLine", { variant: h.variant, quantity: 3 })
      expect(added.status).toBe(200)
      const lineKey = added.json.cart.lines[0].lineKey as string
      h.run(gone)

      const more = await c.call("shop/cart/updateLine", {
        variant: h.variant,
        lineKey,
        quantity: 4,
      })
      expect(more.status).toBe(404)
      const less = await c.call("shop/cart/updateLine", {
        variant: h.variant,
        lineKey,
        quantity: 1,
      })
      expect(less.status).toBe(200)
      expect((await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })).status).toBe(
        404,
      )
      const removed = await c.call("shop/cart/removeLine", { variant: h.variant, lineKey })
      expect(removed.status).toBe(200)
      expect(h.one<number>("SELECT count(*) FROM cart_lines")).toBe(0)
    })
  }
})

describe("shop cart order multiple", () => {
  it("is checked at reservation, not on add or update", async () => {
    for (const [qty, reserves] of [
      [5, false],
      [12, true],
      [24, true],
    ] as const) {
      const h = await commerceHarness(closers)
      h.run("UPDATE product_variants SET order_multiple = 12")
      h.run("UPDATE stock_levels SET on_hand = 100")
      const c = h.client()
      const added = await c.call("shop/cart/addLine", { variant: h.variant, quantity: qty })
      expect(added.status).toBe(200)
      expect(added.json.cart.lines[0].quantityRule).toEqual({ min: 12, step: 12 })
      const r = await c.call(
        "shop/checkout/reserve",
        { paymentMethod: "card", email: "guest@example.com" },
        { "idempotency-key": `multiple-${qty}` },
      )
      if (reserves) {
        expect(r.status).toBe(200)
      } else {
        expect(r.status).toBe(400)
        expect(JSON.stringify(r.json)).toMatch(/NOT_MULTIPLE/)
      }
    }
  })
})
