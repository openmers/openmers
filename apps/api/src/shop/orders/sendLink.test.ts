import { afterEach, expect, it } from "vitest"
import { commerceHarness, signedIn } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

it("mails the order link only when number and e-mail match, and never says which", async () => {
  const h = await commerceHarness(closers)
  const c = await signedIn(h, "jane@example.com")
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const key = { "idempotency-key": "send-link-1" }
  const placed = await c.call("shop/checkout/reserve", { paymentMethod: "cod" }, key)
  const { id, number } = placed.json.order
  h.run("UPDATE customers SET user_id = NULL") // a guest

  const mails = () =>
    h.one<number>('SELECT count(*) FROM outbox WHERE payload LIKE \'%"type":"order_link"%\'')
  const guest = h.client()
  const ask = async (input: { number: string; email: string }) => {
    const res = await guest.call("shop/orders/sendLink", input)
    expect([res.status, res.json]).toEqual([200, { ok: true }])
  }
  await ask({ number, email: "bob@example.com" })
  await ask({ number: "none", email: "jane@example.com" })
  expect(mails()).toBe(0)

  await ask({ number: `#${number}`, email: "Jane@Example.com" })
  await ask({ number, email: "jane@example.com" })
  expect(mails()).toBe(1)
  const payload = h.one<string>("SELECT payload FROM outbox WHERE payload LIKE '%order_link%'")
  expect(JSON.parse(payload)).toMatchObject({
    recipient: "jane@example.com",
    about: { order: id },
    // the signed link itself is made when the mail goes out
    data: { number, order: id },
  })
  expect((await guest.call("shop/orders/sendLink", { number, email: "no" })).status).toBe(400)
})
