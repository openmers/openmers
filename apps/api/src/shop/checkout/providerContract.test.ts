import { setSecret } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import {
  type FakeProvider,
  fakeIyzico,
  fakeStripe,
  type SignedEvent,
} from "./__testing__/providers"
import { admin, commerceHarness, HOST } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** A shop selling through one provider, with a buyer sent to its payment page for 1000 USD. */
async function checkout(create: (now: () => number) => FakeProvider) {
  const h = await commerceHarness(closers)
  const provider = create(() => h.clock.now)
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) =>
    provider.fetch(String(url), init)) as typeof fetch
  closers.push(() => {
    globalThis.fetch = realFetch
  })
  for (const [ref, value] of provider.secrets) {
    await setSecret(h.platform, ref, value, h.clock.now, { type: "system" })
  }
  const a = await admin(h)
  const created = await a.call("admin/paymentMethods/create", {
    code: provider.code,
    name: provider.code,
    handlerCode: provider.code,
    handlerArgs: { mode: "sandbox" },
  })
  expect(created.status, JSON.stringify(created.json)).toBe(200)

  const buyer = h.client()
  await buyer.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const reserved = await buyer.call(
    "shop/checkout/reserve",
    { paymentMethod: provider.code, email: "guest@example.com" },
    { "idempotency-key": "contract-reserve-1" },
  )
  expect(reserved.json.next, JSON.stringify(reserved.json)).toMatchObject({
    kind: "redirect",
    url: `https://pay.test/${provider.code}`,
  })
  const reservation = reserved.json.reservation as string

  const deliver = async (event: SignedEvent) => {
    const res = await h.app.request(`http://${HOST}/hooks/payments/${provider.code}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...event.headers },
      body: event.body,
    })
    return res.status
  }
  const pay = async () => {
    provider.state.status = "paid"
    expect(await deliver(provider.event("payment"))).toBe(200)
  }
  const orders = () => h.one<number>("SELECT count(*) FROM orders")
  const payment = () =>
    h.sqlite.write.prepare("SELECT state, amount, currency, refunded_amount FROM payments").get()
  const refund = async (amount: number, idempotencyKey: string) => {
    const id = h.one<string>("SELECT public_id FROM payments")
    const r = await a.call("admin/payments/refund", { id, amount, idempotencyKey })
    return r.json.state as string
  }
  return { h, provider, buyer, reservation, deliver, pay, orders, payment, refund }
}

/** Every hosted provider module must behave the same behind the port; a new one joins this list. */
describe.each([
  ["iyzico", fakeIyzico],
  ["stripe", fakeStripe],
])("payment provider contract: %s", (_code, create) => {
  it("places one paid order however often the provider and the buyer report back", async () => {
    const s = await checkout(create)
    expect(s.provider.state).toMatchObject({ opened: 1, amount: 1000 })
    await s.pay()
    // the buyer closed the page after paying: the event alone places the order
    expect(s.orders()).toBe(1)
    expect(await s.deliver(s.provider.event("payment"))).toBe(200)
    const back = await s.buyer.call("shop/checkout/return", { reservation: s.reservation })
    expect(back.json.status).toBe("placed")
    expect(s.orders()).toBe(1)
    expect(s.payment()).toEqual({
      state: "settled",
      amount: 1000,
      currency: "USD",
      refunded_amount: 0,
    })
  })

  it("places the order from the return page when the webhook never arrives", async () => {
    const s = await checkout(create)
    s.provider.state.status = "paid"
    const back = await s.buyer.call("shop/checkout/return", { reservation: s.reservation })
    expect(back.json.status).toBe("placed")
    expect(s.payment()).toMatchObject({ state: "settled", amount: 1000 })
  })

  it("refuses a forged event", async () => {
    const s = await checkout(create)
    s.provider.state.status = "paid"
    const event = s.provider.event("payment")
    const headers = Object.fromEntries(
      Object.entries(event.headers).map(([k, v]) => [k, v.replace(/[0-9a-f]{8}$/, "00000000")]),
    )
    expect(await s.deliver({ ...event, headers })).toBe(400)
    expect(await s.deliver({ ...event, headers: {} })).toBe(400)
    expect(s.orders()).toBe(0)
  })

  it("does not place an order when the paid amount differs", async () => {
    const s = await checkout(create)
    s.provider.state.status = "paid"
    s.provider.state.amount = 1
    expect(await s.deliver(s.provider.event("payment"))).toBe(409)
    expect(s.orders()).toBe(0)
  })

  it("keeps the stock for a buyer whose card was declined and may try again", async () => {
    const s = await checkout(create)
    s.provider.state.status = "declined"
    expect(await s.deliver(s.provider.event("payment"))).toBe(200)
    expect(s.orders()).toBe(0)
    expect(s.h.one<number>("SELECT sum(reserved) FROM stock_levels")).toBe(1)
    await s.pay()
    expect(s.orders()).toBe(1)
  })

  it("refunds in parts, once per key", async () => {
    const s = await checkout(create)
    await s.pay()
    expect(await s.refund(300, "contract-refund-1")).toBe("settled")
    expect(await s.refund(300, "contract-refund-1")).toBe("settled")
    expect(s.provider.state).toMatchObject({ refunded: 300, refundCalls: 1 })
    // the provider's own event for that refund changes nothing
    expect(await s.deliver(s.provider.event("refund"))).toBe(200)
    expect(await s.refund(700, "contract-refund-2")).toBe("settled")
    expect(s.payment()).toMatchObject({ refunded_amount: 1000 })
  })

  it("records a refused refund as failed and a lost answer as unknown", async () => {
    const s = await checkout(create)
    await s.pay()
    s.provider.state.refundAnswer = "refuse"
    expect(await s.refund(300, "contract-refund-3")).toBe("failed")
    s.provider.state.refundAnswer = "timeout"
    expect(await s.refund(300, "contract-refund-4")).toBe("unknown")
    expect(s.payment()).toMatchObject({ refunded_amount: 0 })
  })

  it("picks up a refund made in the provider's own dashboard", async () => {
    const s = await checkout(create)
    await s.pay()
    s.provider.state.refunded = 400
    expect(await s.deliver(s.provider.event("refund"))).toBe(200)
    expect(await s.deliver(s.provider.event("refund"))).toBe(200)
    expect(s.payment()).toMatchObject({ refunded_amount: 400 })
  })
})
