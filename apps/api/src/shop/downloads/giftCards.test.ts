import { afterEach, describe, expect, it } from "vitest"
import {
  admin,
  commerceHarness,
  type Harness,
  paidEvent,
  signedIn,
  WEBHOOK_SECRET,
} from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

type Client = ReturnType<Harness["client"]>
type Card = { code: string; amount: number; currency: string; status: string }

/** A shop whose only variant is a gift card, and a signed-in buyer of two of them. */
async function sold() {
  const h = await commerceHarness(closers)
  h.run("UPDATE product_variants SET gift_card = 1, fulfillment_type = 'digital'")
  const owner = await admin(h)
  const jane = await signedIn(h, "jane@example.com")
  await jane.call("shop/cart/addLine", { variant: h.variant, quantity: 2 })
  const { json } = await jane.call(
    "shop/checkout/reserve",
    { paymentMethod: "card" },
    { "idempotency-key": "gift-card-order-1" },
  )
  const reservation = json.reservation as string
  const paid = await h.fake.request(paidEvent(reservation, 2000), WEBHOOK_SECRET)
  await h.webhook("card", paid)
  const back = await jane.call("shop/checkout/return", { reservation })
  const orderId = back.json.order.id as string
  const cards = async (who: Client = jane): Promise<Card[]> =>
    (await who.call("shop/downloads/list", { orderId })).json.giftCards
  const redeem = (who: Client, code = "") => who.call("shop/account/giftCards/redeem", { code })
  return { h, owner, jane, orderId, cards, redeem }
}

describe("gift cards bought in the shop", () => {
  it("gives the buyer one untaxed code per piece, the same one every time", async () => {
    const t = await sold()
    expect(t.h.one<number>("SELECT tax_total FROM orders")).toBe(0)
    const cards = await t.cards()
    expect(cards).toHaveLength(2)
    expect(cards[0]).toMatchObject({ amount: 1000, status: "active" })
    expect(cards[0]?.code).toMatch(/^(?:[A-Z2-9]{4}-){3}[A-Z2-9]{4}$/)
    expect(cards[0]?.code).not.toBe(cards[1]?.code)
    expect(await t.cards()).toEqual(cards)
    expect(t.h.one<number>("SELECT count(*) FROM gift_cards")).toBe(2)
    expect(t.h.one<number>("SELECT count(*) FROM gift_cards WHERE note LIKE 'Order %'")).toBe(2)
  })

  it("anyone with the code can spend it once, and the order can then not be cancelled", async () => {
    const t = await sold()
    const [first] = await t.cards()
    const bob = await signedIn(t.h, "bob@example.com")
    expect((await t.redeem(bob, first?.code)).json).toMatchObject({ balance: 1000 })
    expect((await t.redeem(t.jane, first?.code)).status).toBe(400)
    expect((await t.cards()).map((card) => card.status)).toEqual(["redeemed", "active"])

    const cancel = await t.owner.call("admin/orders/cancel", { id: t.orderId })
    expect(cancel.status).toBe(409)
    expect(t.h.one("SELECT state FROM orders")).toBe("placed")
  })

  it("a cancelled order takes its unused codes with it", async () => {
    const t = await sold()
    const [first] = await t.cards()
    expect((await t.owner.call("admin/orders/cancel", { id: t.orderId })).status).toBe(200)
    expect((await t.redeem(t.jane, first?.code)).status).toBe(400)
    expect((await t.cards()).map((card) => card.status)).toEqual(["void", "void"])
    const listed = await t.owner.call("admin/giftCards/list", {})
    expect(listed.json.items.map((card: Card) => card.status)).toEqual(["void", "void"])
  })

  it("gives nothing before the order is paid, and nothing for lines sold before", async () => {
    const t = await sold()
    t.h.run("UPDATE orders SET payment_status = 'awaiting'")
    expect(await t.cards()).toEqual([])
    t.h.run("UPDATE orders SET payment_status = 'paid'")
    t.h.run("UPDATE order_lines SET gift_card = 0")
    expect(await t.cards()).toEqual([])
  })
})
