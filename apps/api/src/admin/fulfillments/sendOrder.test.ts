import { issueGuestToken } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, NOW } from "../../shop/checkout/testHarness"
import { onHand, paidOrder } from "./__testing__/paidOrder"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("sending an order", () => {
  it("sends a whole order in one call, then delivers it", async () => {
    const h = await commerceHarness(closers)
    const { orderId, lineId } = paidOrder(h, 3)
    const a = await admin(h)
    // one parcel is already packed under its own number
    const lines = [{ orderLineId: lineId, quantity: 1 }]
    const packed = { orderId, lines, trackingNumber: "OLD" }
    expect((await a.call("admin/fulfillments/create", packed)).status).toBe(200)

    const parcel = { orderId, carrier: "UPS", trackingNumber: "NEW" }
    h.run("UPDATE orders SET held_at = ?, hold_reason = 'x' WHERE public_id = ?", NOW, orderId)
    expect((await a.call("admin/fulfillments/shipOrder", parcel)).status).toBe(409)
    h.run("UPDATE orders SET held_at = NULL, hold_reason = NULL WHERE public_id = ?", orderId)

    const before = onHand(h)
    expect((await a.call("admin/fulfillments/deliverOrder", { orderId })).status).toBe(409)
    expect((await a.call("admin/fulfillments/shipOrder", parcel)).json).toEqual({ shipped: 2 })
    expect(onHand(h)).toBe(before - 2)
    const { items } = (await a.call("admin/fulfillments/list", { orderId })).json
    expect(items).toMatchObject([
      { state: "shipped", trackingNumber: "OLD" },
      { state: "shipped", trackingNumber: "NEW", carrier: "UPS" },
    ])
    expect((await a.call("admin/fulfillments/shipOrder", parcel)).status).toBe(409)
    expect((await a.call("admin/fulfillments/deliverOrder", { orderId })).json).toEqual({
      delivered: 2,
    })
    expect((await a.call("admin/orders/get", { id: orderId })).json.order.fulfillmentStatus).toBe(
      "delivered",
    )
  })

  it("corrects the carrier and number of a sent parcel until it arrives", async () => {
    const h = await commerceHarness(closers)
    const { orderId } = paidOrder(h, 1)
    const a = await admin(h)
    const sent = { orderId, carrier: "UPS", trackingNumber: "WRONG" }
    expect((await a.call("admin/fulfillments/shipOrder", sent)).status).toBe(200)
    const { id } = (await a.call("admin/fulfillments/list", { orderId })).json.items[0]
    const token = await issueGuestToken({ platform: h.platform, now: NOW }, orderId)
    const parcel = async (input: Record<string, string>) => {
      const res = await a.call("admin/fulfillments/updateTracking", { id, ...input })
      expect(res.status).toBe(200)
      return (await h.client().call("shop/orders/guest", { token })).json.order.fulfillments[0]
    }
    expect(await parcel({ trackingNumber: "RIGHT" })).toMatchObject({
      carrier: "UPS",
      trackingUrl: "https://www.ups.com/track?tracknum=RIGHT",
    })
    const page = "https://post.example/parcel/77"
    expect(
      await parcel({ carrier: "Post", trackingNumber: "A1", trackingUrl: page }),
    ).toMatchObject({ carrier: "Post", trackingUrl: page })
    // saving it unchanged keeps the page; another number must not keep the old parcel's page
    expect(await parcel({ carrier: "Post" })).toMatchObject({ trackingUrl: page })
    expect(await parcel({ trackingNumber: "A2" })).toMatchObject({ trackingUrl: null })
    expect(await parcel({ carrier: "", trackingNumber: "" })).toMatchObject({
      state: "shipped",
      carrier: null,
      trackingNumber: null,
    })
    await a.call("admin/fulfillments/deliverOrder", { orderId })
    const late = await a.call("admin/fulfillments/updateTracking", { id, carrier: "UPS" })
    expect(late.status).toBe(409)
  })
})
