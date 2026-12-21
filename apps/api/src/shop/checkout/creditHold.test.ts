import type * as core from "@openmers/core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { commerceHarness, type Harness, signedIn } from "./testHarness"

// `stale` makes the read return the raw balance, as a concurrent reserve that read before the
// other reservation was written would; only the atomic insert guard can then stop it.
const read = vi.hoisted(() => ({ stale: false }))
vi.mock("@openmers/core", async (actual) => {
  const real = await actual<typeof core>()
  return {
    ...real,
    availableCredit: (...args: Parameters<typeof real.availableCredit>) =>
      read.stale ? real.getBalance(...args) : real.availableCredit(...args),
  }
})

const closers: (() => void)[] = []
afterEach(() => {
  read.stale = false
  for (const close of closers.splice(0)) close()
})

function grant(h: Harness, email: string, amount: number) {
  h.run(
    `INSERT INTO store_credit_entries (public_id, channel_id, customer_id, amount, currency,
       reason, created_at) VALUES ('scr_hold_1', (SELECT id FROM channels LIMIT 1),
       (SELECT id FROM customers WHERE email = ?), ?, 'USD', 'Test credit', ?)`,
    email,
    amount,
    h.clock.now,
  )
}

const applied = (h: Harness, publicId: string) =>
  h.one<number | null>(
    "SELECT json_extract(snapshot, '$.storeCredit.amount') FROM checkout_reservations WHERE public_id = ?",
    publicId,
  )

async function setup() {
  const h = await commerceHarness(closers)
  const c = await signedIn(h, "hold@example.com")
  grant(h, "hold@example.com", 400)
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  let n = 0
  const reserve = () =>
    c.call(
      "shop/checkout/reserve",
      { paymentMethod: "card", useStoreCredit: true },
      { "idempotency-key": `credit-hold-000${++n}` },
    )
  return { h, reserve }
}

describe("store credit held by open reservations", () => {
  it("does not apply credit another open checkout holds, and frees it once that one ends", async () => {
    const { h, reserve } = await setup()
    const first = await reserve()
    expect(first.json.next).toMatchObject({ kind: "redirect" })
    expect(applied(h, first.json.reservation)).toBe(400)
    const second = await reserve()
    expect(second.status).toBe(200)
    expect(applied(h, second.json.reservation)).toBeNull()
    h.run(
      "UPDATE checkout_reservations SET status = 'expired' WHERE public_id IN (?, ?)",
      first.json.reservation,
      second.json.reservation,
    )
    const third = await reserve()
    expect(applied(h, third.json.reservation)).toBe(400)
  })

  it("the reservation insert refuses credit a stale read thought was free", async () => {
    const { h, reserve } = await setup()
    expect((await reserve()).status).toBe(200)
    read.stale = true
    const raced = await reserve()
    expect(raced.status).toBe(409)
    expect(raced.json).toMatchObject({ code: "CONFLICT" })
    expect(h.one<number>("SELECT count(*) FROM checkout_reservations")).toBe(1)
  })
})
