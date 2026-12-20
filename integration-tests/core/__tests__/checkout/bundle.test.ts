import {
  addLine,
  approveReturn,
  cancelFulfillment,
  cancelOrder,
  createFulfillment,
  receiveReturn,
  releaseReservation,
  requestReturn,
} from "@openmers/core"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW } from "../catalog/helpers"
import { count, level } from "../stock/helpers"
import { reserveCart } from "./helpers"
import { seedSettle } from "./settleHelpers"

// Variant b is a 2-pack of a: it has no stock row and sells from a's, two units per item.
describeOnTargets("checkout with a bundle variant", (getDb) => {
  const db = () => getDb()
  const setup = async () => {
    const s = await seedSettle(db(), { a: 10, b: 0 })
    db()
      .prepare("UPDATE product_variants SET base_variant_id = ?, unit_factor = 2 WHERE id = ?")
      .run(s.ids.a, s.ids.b)
    const cart = s.cart()
    db().prepare("UPDATE carts SET customer_id = ? WHERE public_id = ?").run(s.customerId, cart)
    const ctx = { platform: s.p, now: NOW }
    await addLine(ctx, { cartPublicId: cart, variantPublicId: s.variants.a, quantity: 1 })
    await addLine(ctx, { cartPublicId: cart, variantPublicId: s.variants.b, quantity: 2 })
    const { publicId } = await reserveCart(s.p, s.ctx.channel, cart, s.paymentMethodId)
    const snapshot = db()
      .prepare("SELECT snapshot FROM checkout_reservations WHERE public_id = ?")
      .pluck()
      .get(publicId) as string
    const admin = {
      platform: s.p,
      now: NOW,
      actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
      requestId: "req-1",
      channelId: s.ctx.channel.id,
    }
    const settle = async () => {
      const gross = Number(JSON.parse(snapshot).totals.gross)
      const { orderPublicId } = await s.settle(s.paid(publicId, gross))
      return orderPublicId
    }
    return { s, publicId, allocation: JSON.parse(snapshot).allocation, admin, settle }
  }
  const lines = () =>
    db()
      .prepare("SELECT id, variant_id, quantity, stock_units, location_id FROM order_lines")
      .all() as { id: number; variant_id: number; quantity: number; location_id: number }[]
  const stockA = (s: { ids: { a: number } }) => level(db(), s.ids.a)

  it("reserves base units on the base variant, summing lines that share it", async () => {
    const { s, allocation } = await setup()
    expect(allocation).toEqual([{ variantId: s.ids.a, locationId: s.ids.location, quantity: 5 }])
    expect(stockA(s)).toMatchObject({ on_hand: 10, reserved: 5 })
    expect(count(db(), "stock_levels WHERE variant_id = ?", s.ids.b)).toBe(0)
  })

  it("releases exactly what it reserved", async () => {
    const { s, publicId } = await setup()
    await releaseReservation({ platform: s.p, now: NOW }, { reservationPublicId: publicId })
    expect(stockA(s)).toMatchObject({ on_hand: 10, reserved: 0 })
  })

  it("settles with the allocated location and base units, then cancels back to zero", async () => {
    const { s, admin, settle } = await setup()
    const orderPublicId = await settle()
    expect(lines()).toEqual([
      expect.objectContaining({ variant_id: s.ids.a, stock_units: 1, location_id: s.ids.location }),
      expect.objectContaining({ variant_id: s.ids.b, stock_units: 4, location_id: s.ids.location }),
    ])
    await cancelOrder(admin, { orderPublicId, methodOf: () => undefined })
    expect(stockA(s)).toMatchObject({ on_hand: 10, reserved: 0 })
  })

  it("ships, cancels the shipment and receives a return on the base variant", async () => {
    const { s, admin, settle } = await setup()
    const orderPublicId = await settle()
    db().prepare("UPDATE order_lines SET fulfillment_type = 'physical'").run()
    const shipAll = () =>
      createFulfillment(admin, {
        orderPublicId,
        lines: lines().map((l) => ({ id: l.id, quantity: l.quantity })),
      })
    const first = await shipAll()
    expect(stockA(s)).toMatchObject({ on_hand: 5, reserved: 0 })

    await cancelFulfillment(admin, { fulfillmentPublicId: first.publicId })
    expect(stockA(s)).toMatchObject({ on_hand: 10, reserved: 5 })

    const second = await shipAll()
    db()
      .prepare("UPDATE fulfillments SET state = 'delivered', delivered_at = ? WHERE public_id = ?")
      .run(NOW, second.publicId)
    const bundle = db()
      .prepare("SELECT public_id FROM order_lines WHERE variant_id = ?")
      .pluck()
      .get(s.ids.b) as string
    const ret = await requestReturn(admin, {
      orderPublicId,
      lines: [{ orderLinePublicId: bundle, quantity: 1, restockable: true }],
      kind: "other",
    })
    await approveReturn(admin, { returnPublicId: ret.publicId })
    await receiveReturn(admin, { returnPublicId: ret.publicId })
    expect(stockA(s)).toMatchObject({ on_hand: 7, reserved: 0 })
  })
})
