import {
  adjustStock,
  createOffer,
  createProduct,
  getOffer,
  getProduct,
  publishOffer,
  reindexProduct,
  setPrices,
} from "@openmers/core"
import { afterEach, expect, it } from "vitest"
import { commerceHarness, NOW, paidEvent, WEBHOOK_SECRET } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

let orders = 0

/** A shop where a guest has just paid for a pen; `sticker` is another product, at 500. */
async function setup() {
  const h = await commerceHarness(closers)
  const made = await createProduct(h.ctx, {
    status: "active",
    translations: [{ lang: "en", name: "Sticker", slug: "sticker" }],
    variants: [{ sku: "STICKER", taxCategoryCode: "standard" }],
  })
  const sticker = (await getProduct(h.ctx, made.publicId))?.variants[0]?.publicId ?? ""
  h.run("UPDATE product_variants SET fulfillment_type = 'digital'")
  const priceListPublicId = h.one<string>("SELECT public_id FROM price_lists")
  await setPrices(h.ctx, {
    priceListPublicId,
    items: [{ variantPublicId: sticker, amount: 500 }],
  })
  const locationPublicId = h.one<string>("SELECT public_id FROM stock_locations")
  await adjustStock(h.ctx, { variantPublicId: sticker, locationPublicId, delta: 5 })
  const pen = h.one<string>("SELECT public_id FROM products ORDER BY id LIMIT 1")
  for (const id of [pen, made.publicId]) await reindexProduct(h.platform, id)

  const client = h.client()
  const order = async () => {
    await client.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const key = { "idempotency-key": `after-order-${++orders}` }
    const input = { paymentMethod: "card", email: "guest@example.com" }
    const { reservation } = (await client.call("shop/checkout/reserve", input, key)).json
    await h.webhook("card", await h.fake.request(paidEvent(reservation, 1000), WEBHOOK_SECRET))
    return (await client.call("shop/checkout/return", { reservation })).json.guestToken as string
  }
  const offer = async (config: Record<string, unknown>) => {
    const { publicId } = await createOffer(h.ctx, { kind: "after", name: "After", config })
    await publishOffer(h.ctx, publicId)
    h.commerce.invalidate?.()
    return publicId
  }
  return { h, client, order, offer, pen, sticker, product: made.publicId }
}

it("offers a product after the order, and puts it into the cart at its price once", async () => {
  const { h, client, order, offer, sticker, product } = await setup()
  const token = await order()
  expect((await client.call("shop/offers/after", { token })).json).toEqual({
    item: null,
    accepted: 0,
  })
  const id = await offer({
    steps: [
      { product, bp: 4000 },
      { product, when: "declined", bp: 6000 },
    ],
  })
  const { item } = (await client.call("shop/offers/after", { token })).json
  expect(item).toMatchObject({ step: 0, until: NOW + 30 * 60_000, offer: { id } })

  const answer = (more: object) =>
    client.call("shop/offers/answer", { token, id, step: 0, ...more })
  // the discount is for the product offered, not for another one
  expect((await answer({ variant: h.variant })).status).toBe(400)
  expect((await answer({ variant: sticker })).json).toEqual({ item: null, accepted: 1 })
  h.run("UPDATE promotion_codes SET expires_at = 4102444800000")
  const cart = async () => (await client.call("shop/cart/get")).json.cart
  expect(await cart()).toMatchObject({
    lines: [{ variant: sticker, quantity: 1 }],
    totals: { discount: 200 },
  })
  // a second press changes nothing
  expect((await answer({ variant: sticker })).json.accepted).toBe(1)
  expect((await cart()).lines).toMatchObject([{ quantity: 1 }])
  // more of it is for the usual price
  await client.call("shop/cart/addLine", { variant: sticker, quantity: 1 })
  expect((await cart()).totals.discount).toBe(200)
  const { stats } = await getOffer(h.ctx, id)
  expect(stats.answers?.slice(0, 2)).toEqual([
    { accepted: 1, declined: 0 },
    { accepted: 0, declined: 0 },
  ])
})

it("goes on to the next offer after a no, and ends with its time", async () => {
  const { h, client, order, offer, pen, product } = await setup()
  const token = await order()
  await offer({ products: ["prd_other"], steps: [{ product }] })
  const id = await offer({
    products: [pen],
    customers: "new",
    minAmount: 1000,
    steps: [{ product }, { product, when: "declined" }],
  })
  const no = (step: number) => client.call("shop/offers/answer", { token, id, step })
  expect((await no(0)).json).toMatchObject({ item: { step: 1 }, accepted: 0 })
  expect((await client.call("shop/cart/get")).json.cart?.lines ?? []).toEqual([])
  expect((await no(1)).json).toEqual({ item: null, accepted: 0 })

  // the second order of the same buyer is not a first one
  const second = await order()
  expect((await client.call("shop/offers/after", { token: second })).json.item).toBeNull()
  await offer({ steps: [{ product }] })
  const later = async () => (await client.call("shop/offers/after", { token: second })).json.item
  expect(await later()).toMatchObject({ step: 0 })
  h.run("UPDATE catalog_index SET stock_bucket = 'out'")
  expect(await later()).toBeNull()
  h.run("UPDATE catalog_index SET stock_bucket = 'in_stock'")
  h.clock.now = NOW + 31 * 60_000
  expect(await later()).toBeNull()
  expect((await client.call("shop/offers/after", { token: "otk_unknown" })).status).toBe(404)
})

it("previews settings that are not saved, and the saved ones when they do not fit", async () => {
  const { h, client, product } = await setup()
  const config = { steps: [{ product, heading: "Saved" }] }
  const { publicId: id } = await createOffer(h.ctx, { kind: "after", name: "After", config })
  const heading = async (typed?: object) => {
    const { json } = await client.call("shop/offers/preview", { id, config: typed })
    return json.item.config.steps[0].heading
  }
  expect(await heading()).toBe("Saved")
  expect(await heading({ steps: [{ product, heading: "Typed" }] })).toBe("Typed")
  expect(await heading({ steps: "nothing like that" })).toBe("Saved")
})
