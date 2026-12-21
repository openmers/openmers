import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("shop checkout return", () => {
  it("uses the provider session reference when the request has no reference", async () => {
    const h = await commerceHarness(closers)
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "card", email: "session@example.com" },
      { "idempotency-key": "session-key-0001" },
    )
    expect(r.status).toBe(200)
    const reference = "tok-session-1"
    const reservation = r.json.reservation
    h.run(
      "UPDATE checkout_reservations SET snapshot = json_set(snapshot, '$.providerSession', json(?)) WHERE public_id = ?",
      JSON.stringify({ reference, expiresAt: h.clock.now + 1_800_000 }),
      reservation,
    )
    h.fake.setTruth(reference, {
      kind: "paid",
      eventId: "evt_session_1",
      reservationPublicId: reservation,
      reference,
      amount: 1000,
      currency: "USD",
      captured: true,
    })

    const back = await c.call("shop/checkout/return", { reservation })
    expect(back.json).toMatchObject({ status: "placed" })
    expect(h.one<number>("SELECT count(*) FROM orders")).toBe(1)
  })
})
