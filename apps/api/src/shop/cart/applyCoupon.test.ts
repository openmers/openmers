import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, type Harness, NOW } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const ACTION = { code: "linePercent", args: { bp: 1000 } }

async function setup(h: Harness) {
  const adm = await admin(h)
  for (const promo of [
    { name: "Live", couponCode: "SAVE10", actions: [ACTION] },
    { name: "Later", couponCode: "LATER", startsAt: NOW + 86_400_000, actions: [ACTION] },
  ]) {
    expect((await adm.call("admin/promotions/create", promo)).status).toBe(200)
  }
  const c = h.client()
  expect((await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })).status).toBe(200)
  return c
}

describe("shop cart applyCoupon", () => {
  it("trims and uppercases the code; a not-yet-started coupon answers like an unknown one", async () => {
    const h = await commerceHarness(closers)
    const c = await setup(h)
    const unknown = await c.call("shop/cart/applyCoupon", { code: "NOPE" })
    const later = await c.call("shop/cart/applyCoupon", { code: "later" })
    expect(unknown.status).toBe(400)
    expect(later.status).toBe(400)
    expect(later.json).toEqual(unknown.json)
    const ok = await c.call("shop/cart/applyCoupon", { code: "  save10 " })
    expect(ok.status).toBe(200)
    expect(ok.json.cart.couponCodes).toEqual(["SAVE10"])
  })

  it("caps tries per cart, so a valid code is refused once the budget is spent", async () => {
    const h = await commerceHarness(closers)
    const c = await setup(h)
    for (let i = 0; i < 20; i++) {
      expect((await c.call("shop/cart/applyCoupon", { code: `GUESS${i}` })).status).toBe(400)
    }
    const blocked = await c.call("shop/cart/applyCoupon", { code: "SAVE10" })
    expect(blocked.status).toBe(429)
    expect(blocked.json).toMatchObject({ code: "RATE_LIMITED" })
  })
})
