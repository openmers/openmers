import { createNotifyHandlers } from "@openmers/core"
import { afterEach, expect, it } from "vitest"
import { admin, commerceHarness, NOW } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

it("mails the bank details once when a checkout waits for a transfer, not for cash", async () => {
  const h = await commerceHarness(closers)
  const mails = () =>
    h.one<string>(
      "SELECT json_group_array(json(payload)) FROM outbox WHERE json_extract(payload, '$.type') = 'bank_transfer'",
    )
  const buy = async (paymentMethod: string, key: string) => {
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const body = { paymentMethod, email: "guest@example.com" }
    const first = await c.call("shop/checkout/reserve", body, { "idempotency-key": key })
    await c.call("shop/checkout/reserve", body, { "idempotency-key": key })
    return first.json
  }
  await buy("cod", "cod-key-00001")
  expect(JSON.parse(mails())).toEqual([])

  const { reservation, next } = await buy("bank", "bank-key-0001")
  // no mail provider in this harness, so the page must not promise an e-mail
  expect(next).toMatchObject({ kind: "pending", emailed: false })
  expect(JSON.parse(mails())).toMatchObject([
    {
      recipient: "guest@example.com",
      data: { reference: reservation.slice(4), iban: "DE89370400440532013000", amount: "$10.00" },
    },
  ])
  // the reserved items must not be bought a second time from the same cart
  expect(h.one("SELECT count(*) FROM carts WHERE status = 'active'")).toBe(0)
})

it("tells the merchant that a transfer is expected, unless it is already confirmed", async () => {
  const h = await commerceHarness(closers)
  await admin(h)
  const c = h.client()
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const { json } = await c.call(
    "shop/checkout/reserve",
    { paymentMethod: "bank", email: "guest@example.com" },
    { "idempotency-key": "bank-key-0002" },
  )
  const event = JSON.parse(
    h.one<string>(
      "SELECT json_object('publicId', public_id, 'payload', json(payload)) FROM outbox WHERE event = 'checkout.transfer_waiting'",
    ),
  )
  const run = () =>
    createNotifyHandlers()["checkout.transfer_waiting"]?.(event, { platform: h.platform, now: NOW })
  const mails = () =>
    JSON.parse(
      h.one<string>(
        "SELECT json_group_array(json(payload)) FROM outbox WHERE json_extract(payload, '$.type') = 'transfer_waiting_admin'",
      ),
    )
  h.run("UPDATE checkout_reservations SET status = 'settled'")
  await run()
  expect(mails()).toEqual([])
  h.run("UPDATE checkout_reservations SET status = 'active'")
  await run()
  await run()
  expect(mails()).toMatchObject([
    {
      recipient: "owner@example.com",
      data: { amount: "$10.00", reference: json.reservation.slice(4) },
    },
  ])
})
