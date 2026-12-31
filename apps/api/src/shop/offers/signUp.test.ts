import { createOffer, deleteOffer, pauseOffer, publishOffer } from "@openmers/core"
import { afterEach, expect, it } from "vitest"
import { commerceHarness } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function setup(config: Record<string, unknown>) {
  const h = await commerceHarness(closers)
  const { publicId } = await createOffer(h.ctx, { kind: "popup", name: "Welcome", config })
  const c = h.client()
  const signUp = (email: string) => c.call("shop/offers/signUp", { id: publicId, email })
  return { h, c, publicId, signUp }
}

it("gives each address one code of its own, which works once and outlives the pop-up", async () => {
  const { h, c, publicId, signUp } = await setup({ bp: 2000, codePrefix: "hi", codeDays: 7 })
  expect((await signUp("a@example.com")).status).toBe(404)
  await publishOffer(h.ctx, publicId)

  // without a code nobody gets the discount
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  expect((await c.call("shop/cart/get")).json.cart.totals.discount).toBe(0)

  const first = (await signUp(" A@Example.com ")).json
  expect(first).toMatchObject({ prize: null, code: expect.stringMatching(/^HI\w{10}$/) })
  expect((await signUp("a@example.com")).json).toEqual(first)
  expect((await signUp("b@example.com")).json.code).not.toBe(first.code)
  expect((await signUp("not an address")).status).toBe(400)
  const events = "SELECT count FROM offer_stats WHERE event = 'signup'"
  expect(h.one(events)).toBe(2)
  const mails = "SELECT count(*) FROM outbox WHERE payload LIKE '%\"offer_code\"%'"
  expect(h.one(mails)).toBe(2)
  // a customer, but one who has not agreed to anything yet
  expect(h.one("SELECT count(*) FROM customers WHERE email = 'a@example.com'")).toBe(1)
  expect(h.one("SELECT count(*) FROM consents")).toBe(0)

  await pauseOffer(h.ctx, publicId)
  h.commerce.invalidate?.()
  expect((await signUp("c@example.com")).status).toBe(404)
  // the clock of this shop stands in the past, the one of the database does not
  h.run("UPDATE promotion_codes SET expires_at = 4102444800000")
  const applied = await c.call("shop/cart/applyCoupon", { code: first.code })
  expect(applied.json.cart.totals.discount).toBe(200)
  h.run("UPDATE promotion_codes SET expires_at = 1")
  expect((await c.call("shop/cart/get")).json.cart.totals.discount).toBe(0)
})

it("draws a slice of the wheel, with a code only where there is something to win", async () => {
  const prizes = [
    { label: "Next time", reward: "none", weight: 0 },
    { label: "Free shipping", reward: "shipping", weight: 5 },
  ]
  const { h, publicId, signUp } = await setup({ type: "wheel", prizes, mailCode: false })
  await publishOffer(h.ctx, publicId)
  expect((await signUp("a@example.com")).json).toMatchObject({
    prize: 1,
    code: expect.any(String),
    expiresAt: null,
  })
  await deleteOffer(h.ctx, publicId)
  expect(h.one("SELECT count(*) FROM offer_signups")).toBe(0)
})
