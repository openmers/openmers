import { issueGuestToken } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, NOW } from "../../shop/checkout/testHarness"
import { onHand, paidOrder } from "./__testing__/paidOrder"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("admin fulfillments", () => {
  it("creates, lists and transitions a shipment; stock moves once", async () => {
    const h = await commerceHarness(closers)
    const { orderId, lineId } = paidOrder(h, 2)
    const a = await admin(h)

    const before = onHand(h)
    const created = await a.call("admin/fulfillments/create", {
      orderId,
      lines: [{ orderLineId: lineId, quantity: 1 }],
      carrier: "DHL",
      trackingNumber: "T-1",
    })
    expect(created.status).toBe(200)
    const id = created.json.id as string
    expect(onHand(h)).toBe(before - 1)

    const list = await a.call("admin/fulfillments/list", { orderId })
    expect(list.json.items).toHaveLength(1)
    expect(list.json.items[0]).toMatchObject({
      state: "pending",
      carrier: "DHL",
      trackingNumber: "T-1",
    })
    expect((await a.call("admin/orders/get", { id: orderId })).json.order.fulfillmentStatus).toBe(
      "partially_fulfilled",
    )

    expect((await a.call("admin/fulfillments/markShipped", { id })).status).toBe(200)
    expect((await a.call("admin/fulfillments/markDelivered", { id })).status).toBe(200)

    const restored = onHand(h)
    const second = await a.call("admin/fulfillments/create", {
      orderId,
      lines: [{ orderLineId: lineId, quantity: 1 }],
    })
    expect((await a.call("admin/fulfillments/cancel", { id: second.json.id })).status).toBe(200)
    expect(onHand(h)).toBe(restored)
  })

  it("rejects a second shipped call and reads another channel as 404", async () => {
    const h = await commerceHarness(closers)
    const { orderId, lineId } = paidOrder(h, 1)
    const a = await admin(h)
    const id = (
      await a.call("admin/fulfillments/create", {
        orderId,
        lines: [{ orderLineId: lineId, quantity: 1 }],
      })
    ).json.id as string

    expect((await a.call("admin/fulfillments/markShipped", { id })).status).toBe(200)
    expect((await a.call("admin/fulfillments/markShipped", { id })).status).toBe(409)

    h.run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
       VALUES ('chn_2', 'other', 'USD', '["USD"]', '["en"]', ?, ?)`,
      NOW,
      NOW,
    )
    h.run("UPDATE orders SET channel_id = 2 WHERE public_id = ?", orderId)
    expect((await a.call("admin/fulfillments/list", { orderId })).status).toBe(404)
  })

  it("shows shipment state in the customer order DTO", async () => {
    const h = await commerceHarness(closers)
    const { orderId, lineId } = paidOrder(h, 1)
    const a = await admin(h)
    const id = (
      await a.call("admin/fulfillments/create", {
        orderId,
        lines: [{ orderLineId: lineId, quantity: 1 }],
        carrier: "UPS",
      })
    ).json.id as string
    await a.call("admin/fulfillments/markShipped", { id, trackingNumber: "TRACK-9" })

    const token = await issueGuestToken({ platform: h.platform, now: NOW }, orderId)
    const c = h.client()
    const view = await c.call("shop/orders/guest", { token })
    expect(view.status).toBe(200)
    expect(view.json.order.fulfillments).toEqual([
      {
        state: "shipped",
        carrier: "UPS",
        trackingNumber: "TRACK-9",
        // UPS is a carrier we know, so nobody had to paste its page
        trackingUrl: "https://www.ups.com/track?tracknum=TRACK-9",
        deliveredAt: null,
      },
    ])
  })

  it("remembers the pasted tracking page for the carrier's next shipments", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const ship = async (extra: Record<string, string>) => {
      const { orderId, lineId } = paidOrder(h, 1)
      const lines = [{ orderLineId: lineId, quantity: 1 }]
      const created = await a.call("admin/fulfillments/create", { orderId, lines, ...extra })
      expect(created.status).toBe(200)
      const token = await issueGuestToken({ platform: h.platform, now: NOW }, orderId)
      const view = await h.client().call("shop/orders/guest", { token })
      return view.json.order.fulfillments[0].trackingUrl
    }
    const page = "https://carrier.example/track?no="
    expect(await ship({ carrier: "Post", trackingNumber: "A1" })).toBeNull()
    expect(await ship({ carrier: "Post", trackingNumber: "A2", trackingUrl: `${page}A2` })).toBe(
      `${page}A2`,
    )
    expect(await ship({ carrier: "post", trackingNumber: "A3" })).toBe(`${page}A3`)
    expect(await ship({ carrier: "Other", trackingNumber: "A4" })).toBeNull()
    const { orderId, lineId } = paidOrder(h, 1)
    const lines = [{ orderLineId: lineId, quantity: 1 }]
    const trackingUrl = "javascript:alert(1)"
    const bad = await a.call("admin/fulfillments/create", { orderId, lines, trackingUrl })
    expect(bad.status).toBe(400)
  })
})
