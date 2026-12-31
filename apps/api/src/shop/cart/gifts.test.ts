import {
  adjustStock,
  type Ctx,
  createOffer,
  createProduct,
  getProduct,
  pauseOffer,
  publishOffer,
  updateOffer,
} from "@openmers/core"
import { afterEach, expect, it } from "vitest"
import { commerceHarness, type Json, paidEvent, WEBHOOK_SECRET } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** A shop that gives a sticker from two items on. */
async function setup(stock = 5) {
  const h = await commerceHarness(closers)
  const ctx: Ctx = h.ctx
  const made = await createProduct(ctx, {
    status: "active",
    translations: [{ lang: "en", name: "Sticker", slug: "sticker" }],
    variants: [{ sku: "STICKER", taxCategoryCode: "standard" }],
  })
  const sticker = (await getProduct(ctx, made.publicId))?.variants[0]?.publicId ?? ""
  h.run("UPDATE product_variants SET fulfillment_type = 'digital'")
  const locationPublicId = h.one<string>("SELECT public_id FROM stock_locations")
  if (stock > 0) {
    await adjustStock(ctx, { variantPublicId: sticker, locationPublicId, delta: stock })
  }
  const { publicId } = await createOffer(ctx, {
    kind: "gift",
    name: "Sticker",
    config: { product: made.publicId, at: 2 },
  })
  await publishOffer(ctx, publicId)
  const client = h.client()
  const lines = async (path: string, input: object = {}) => {
    const { status, json } = await client.call(`shop/cart/${path}`, input)
    if (status !== 200) return status
    return (json.cart.lines as Json[]).map(({ variant, quantity, gift, amount }) => [
      variant === sticker ? "sticker" : "pen",
      quantity,
      gift ?? false,
      amount,
    ])
  }
  return { h, ctx, client, lines, sticker, offer: publicId }
}

it("puts a gift into the cart once it is earned, and takes it out again", async () => {
  const { h, client, lines, sticker } = await setup()
  const pen = { variant: h.variant }
  expect(await lines("addLine", { ...pen, quantity: 1 })).toEqual([["pen", 1, false, 1000]])
  const both = [
    ["pen", 2, false, 2000],
    ["sticker", 1, true, 0],
  ]
  expect(await lines("updateLine", { ...pen, lineKey: "", quantity: 2 })).toEqual(both)
  expect(await lines("get")).toEqual(both)
  const lineKey = h.one<string>("SELECT line_key FROM cart_lines WHERE custom_price = 0")
  expect(await lines("updateLine", { variant: sticker, lineKey, quantity: 9 })).toBe(400)
  // taken out by hand it comes back while it is earned; and it does not earn itself
  expect(await lines("removeLine", { variant: sticker, lineKey })).toEqual(both)
  expect(await lines("updateLine", { ...pen, lineKey: "", quantity: 1 })).toEqual([
    ["pen", 1, false, 1000],
  ])
  await lines("updateLine", { ...pen, lineKey: "", quantity: 2 })
  const placed = await client.call(
    "shop/checkout/reserve",
    { paymentMethod: "card", email: "guest@example.com" },
    { "idempotency-key": "gift-order-1" },
  )
  expect(placed.json).toMatchObject({ reservation: expect.any(String) })
  expect(h.one("SELECT reserved FROM stock_levels ORDER BY variant_id DESC LIMIT 1")).toBe(1)
  const paid = await h.fake.request(paidEvent(placed.json.reservation, 2000), WEBHOOK_SECRET)
  await h.webhook("card", paid)
  const units = "SELECT group_concat(quantity || ':' || base_unit_price) FROM order_lines"
  expect(h.one(units)).toBe("2:1000,1:0")
})

it("gives nothing that is sold out", async () => {
  const { h, lines } = await setup(0)
  const pens = [["pen", 2, false, 2000]]
  expect(await lines("addLine", { variant: h.variant, quantity: 2 })).toEqual(pens)
  expect(await lines("get")).toEqual(pens)
})

it("stops with the sales tool", async () => {
  const { h, ctx, lines, offer } = await setup()
  await updateOffer(ctx, { publicId: offer, config: { at: 1, basis: "amount" } })
  h.commerce.invalidate?.()
  expect(await lines("addLine", { variant: h.variant, quantity: 1 })).toHaveLength(2)
  await pauseOffer(ctx, offer)
  h.commerce.invalidate?.()
  expect(await lines("get")).toEqual([["pen", 1, false, 1000]])
  expect(h.one("SELECT count(*) FROM cart_lines")).toBe(1)
})
