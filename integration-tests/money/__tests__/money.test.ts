import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { createOutside, type Outside } from "../support/outside"
import { type RunningShop, startNode, startWorker } from "../support/servers"
import { type Json, openShop } from "../support/shop"

describe.each([
  ["Node + SQLite", startNode],
  ["Workers + D1", startWorker],
])("money path on %s", (_target, start) => {
  let outside: Outside
  let running: RunningShop
  let shop: Awaited<ReturnType<typeof openShop>>

  beforeAll(async () => {
    outside = createOutside()
    running = await start(outside)
    shop = await openShop(running, outside)
  })
  afterAll(() => running?.stop())

  it("1. a guest pays by card, gets an order and one e-mail about it", async () => {
    const variant = await shop.product(3)
    const buyer = await shop.buyer(variant, "first@example.com")
    const { json } = await buyer.reserve()
    expect(json.next).toMatchObject({ kind: "redirect", url: "https://pay.test/stripe" })
    const page = outside.payment(json.reservation)
    // 40.00 + 5.00 delivery, tax included
    expect(page.state).toMatchObject({ amount: 4500, currency: "eur" })
    expect(await buyer.back(json.reservation)).toMatchObject({ status: "pending" })

    page.state.status = "paid"
    expect(await shop.notify(json.reservation)).toBe(200)
    // placed by the event alone, so a buyer who closed the page after paying still gets the order
    const placed = await shop.admin.must("admin/orders/list", {})
    expect(placed.items).toHaveLength(1)
    const back = await buyer.back(json.reservation)
    expect(back.status).toBe("placed")
    expect(await shop.order(back.order.id)).toMatchObject({
      paymentStatus: "paid",
      totalGross: 4500,
      payments: [{ state: "settled", amount: 4500, currency: "EUR" }],
    })
    expect(await shop.stockOf(variant)).toMatchObject({ onHand: 3, reserved: 1, available: 2 })

    await vi.waitFor(
      async () => {
        await running.runJobs()
        expect(outside.mailsTo("first@example.com")).toHaveLength(1)
      },
      { timeout: 20_000, interval: 500 },
    )
    const [mail] = outside.mailsTo("first@example.com")
    expect(mail?.subject).toContain(back.order.number)
    expect(mail?.text).toContain("€45.00")
  })

  it("2. a declined card can be tried again and gives one order", async () => {
    const variant = await shop.product(1)
    const buyer = await shop.buyer(variant, "second@example.com")
    const { json } = await buyer.reserve()
    const page = outside.payment(json.reservation)
    page.state.status = "declined"
    expect(await shop.notify(json.reservation)).toBe(200)
    expect(await buyer.back(json.reservation)).toMatchObject({ status: "pending", order: null })
    expect(await shop.stockOf(variant)).toMatchObject({ available: 0 })

    page.state.status = "paid"
    expect(await shop.notify(json.reservation)).toBe(200)
    const back = await buyer.back(json.reservation)
    expect(back.status).toBe("placed")
    expect((await shop.order(back.order.id)).payments).toHaveLength(1)
  })

  it("3. two buyers go for the last piece and one of them gets it", async () => {
    const variant = await shop.product(1)
    const buyers = await Promise.all([
      shop.buyer(variant, "fast@example.com"),
      shop.buyer(variant, "slow@example.com"),
    ])
    const answers = await Promise.all(buyers.map((buyer) => buyer.reserve()))
    expect(answers.map((a) => a.status).sort()).toEqual([200, 409])
    const winner = answers.findIndex((a) => a.status === 200)
    const reservation = answers[winner]?.json.reservation as string
    outside.payment(reservation).state.status = "paid"
    expect(await shop.notify(reservation)).toBe(200)
    expect(await buyers[winner]?.back(reservation)).toMatchObject({ status: "placed" })
    expect(await shop.stockOf(variant)).toMatchObject({ onHand: 1, reserved: 1, available: 0 })
  })

  it("4. the merchant refunds a part and then the rest, never more", async () => {
    const buyer = await shop.buyer(await shop.product(1), "refund@example.com")
    const { json } = await buyer.reserve()
    const page = outside.payment(json.reservation)
    page.state.status = "paid"
    await shop.notify(json.reservation)
    const { order } = await buyer.back(json.reservation)
    const [payment] = (await shop.order(order.id)).payments
    const refund = (amount: number, idempotencyKey: string) =>
      shop.admin.call("admin/payments/refund", { id: payment.id, amount, idempotencyKey })

    expect((await refund(1500, "refund-part-1")).json).toMatchObject({ state: "settled" })
    expect((await refund(1500, "refund-part-1")).json).toMatchObject({ state: "settled" })
    expect(await shop.notify(json.reservation, "refund")).toBe(200)
    expect(await shop.order(order.id)).toMatchObject({ paymentStatus: "partially_refunded" })
    expect((await refund(3001, "refund-too-much")).status).toBe(409)
    expect((await refund(3000, "refund-part-2")).json).toMatchObject({ state: "settled" })
    expect(await shop.order(order.id)).toMatchObject({
      paymentStatus: "refunded",
      payments: [{ refunded: 4500 }],
    })
    expect(page.state).toMatchObject({ refunded: 4500, refundCalls: 2 })
  })

  it("5. the same payment event several times at once gives one order", async () => {
    const variant = await shop.product(2)
    const buyer = await shop.buyer(variant, "twice@example.com")
    const { json } = await buyer.reserve()
    outside.payment(json.reservation).state.status = "paid"
    const answers = await Promise.all([1, 2, 3].map(() => shop.notify(json.reservation)))
    // a loser of the race may ask the provider to deliver again, and that must be harmless
    expect(answers).toContain(200)
    expect(await shop.notify(json.reservation)).toBe(200)
    const { order } = await buyer.back(json.reservation)
    expect((await shop.order(order.id)).payments).toHaveLength(1)
    expect(await shop.stockOf(variant)).toMatchObject({ reserved: 1, available: 1 })
  })

  it("6. an outside agent reads the shop with its key and cannot refund by itself", async () => {
    const permissions = ["orders:read", "orders:write"]
    const { key } = await shop.admin.must("admin/apiKeys/create", { name: "Agent", permissions })
    const call = async (name: string, args: object = {}) => {
      const res = await fetch(`${running.url}/api/mcp`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      })
      const { result } = (await res.json()) as Json
      return { refused: result.isError, ...JSON.parse(result.content[0].text) }
    }
    const { data } = await call("orders_list")
    expect(data.items.length).toBeGreaterThan(0)
    const [payment] = (await shop.order(data.items[0].id)).payments
    const refund = { id: payment.id, amount: 100, idempotencyKey: "agent-refund" }
    expect(await call("payments_refund", refund)).toMatchObject({ refused: true })
    expect((await shop.order(data.items[0].id)).payments[0].refunded).toBe(payment.refunded)
  })
})
