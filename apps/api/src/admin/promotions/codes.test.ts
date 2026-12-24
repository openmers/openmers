import { afterEach, expect, it } from "vitest"
import {
  admin,
  commerceHarness,
  type Harness,
  paidEvent,
  WEBHOOK_SECRET,
} from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function setup() {
  const h = await commerceHarness(closers)
  const adm = await admin(h)
  const made = await adm.call("admin/promotions/create", {
    name: "VIP",
    actions: [{ code: "linePercent", args: { bp: 1000 } }],
  })
  const publicId = made.json.publicId as string
  const created = await adm.call("admin/promotions/createCodes", {
    publicId,
    count: 3,
    prefix: "vip-",
  })
  expect(created.status).toBe(200)
  return { h, adm, publicId, codes: created.json.codes as string[] }
}

async function cartWith(h: Harness, code?: string) {
  const c = h.client()
  const added = await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  if (!code) return { c, view: added }
  return { c, view: await c.call("shop/cart/applyCoupon", { code }) }
}

const reserve = (c: ReturnType<Harness["client"]>, email: string) =>
  c.call(
    "shop/checkout/reserve",
    { paymentMethod: "card", email },
    { "idempotency-key": `key-codes-${email}` },
  )

it("a one-time code works for one order and the promotion never applies without a code", async () => {
  const { h, adm, publicId, codes } = await setup()
  const [code = ""] = codes
  expect(codes).toHaveLength(3)
  expect(code).toMatch(/^VIP-[A-Z2-9]{10}$/)

  expect((await cartWith(h)).view.json.cart.totals.discount).toBe(0)
  expect((await cartWith(h, "VIP-NOPE")).view.status).toBe(400)
  // two shoppers hold the same code; the first checkout spends it
  const first = await cartWith(h, ` ${code.toLowerCase()} `)
  const second = await cartWith(h, code)
  expect(first.view.json.cart.totals.discount).toBe(100)
  expect(second.view.json.cart.totals.discount).toBe(100)

  const held = await reserve(first.c, "a@example.com")
  expect(held.status).toBe(200)
  expect((await first.c.call("shop/cart/get", {})).json.cart.totals.discount).toBe(100)
  expect((await second.c.call("shop/cart/get", {})).json.cart.totals.discount).toBe(0)
  expect((await cartWith(h, code)).view.status).toBe(400)

  const rsv = held.json.reservation as string
  await h.webhook("card", await h.fake.request(paidEvent(rsv, 900), WEBHOOK_SECRET))
  const paid = await first.c.call("shop/checkout/return", { reservation: rsv })
  const order = paid.json.order as { id: string; number: string }

  const list = await adm.call("admin/promotions/codes", { publicId, limit: 2 })
  expect(list.json).toMatchObject({ total: 3, used: 1, nextCursor: expect.any(String) })
  expect(list.json.items[0]).toEqual({
    code,
    usedAt: expect.any(Number),
    orderNumber: order.number,
  })
  const rest = await adm.call("admin/promotions/codes", { publicId, cursor: list.json.nextCursor })
  expect(rest.json.items.map((item: { code: string }) => item.code)).toEqual([codes[2]])
  const gone = await adm.call("admin/promotions/deleteCodes", { publicId, codes: [code, codes[1]] })
  expect(gone.json).toEqual({ ok: true, deleted: 1 })
  expect((await cartWith(h, codes[1])).view.status).toBe(400)
  expect((await cartWith(h, codes[2])).view.status).toBe(200)
  expect((await adm.call("admin/promotions/deleteCodes", { publicId })).json.deleted).toBe(1)
  expect((await adm.call("admin/promotions/codes", { publicId })).json).toMatchObject({ total: 1 })
  const detail = await adm.call("admin/orders/get", { id: order.id })
  expect(detail.json.order.discounts).toMatchObject([{ name: "VIP", couponCode: code }])
  const found = await adm.call("admin/promotions/list", { q: code.toLowerCase() })
  expect(found.json.items).toMatchObject([{ publicId, uniqueCodes: true }])
})

it("refuses codes for a promotion that is not there", async () => {
  const { adm } = await setup()
  const missing = await adm.call("admin/promotions/createCodes", { publicId: "prm_x", count: 1 })
  expect(missing.status).toBe(404)
})
