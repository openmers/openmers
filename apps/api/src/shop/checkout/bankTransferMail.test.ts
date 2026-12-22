import { afterEach, expect, it } from "vitest"
import { commerceHarness } from "./testHarness"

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
  expect(next.kind).toBe("pending")
  expect(JSON.parse(mails())).toMatchObject([
    {
      recipient: "guest@example.com",
      data: { reference: reservation, iban: "DE89370400440532013000", amount: "$10.00" },
    },
  ])
  // the reserved items must not be bought a second time from the same cart
  expect(h.one("SELECT count(*) FROM carts WHERE status = 'active'")).toBe(0)
})
