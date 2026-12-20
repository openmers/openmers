import { createGiftCard } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, NOW, signedIn } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function setup() {
  const h = await commerceHarness(closers)
  const customer = await signedIn(h, "gift@example.com")
  const channelId = h.one<number>("SELECT id FROM channels WHERE code = 'main'")
  const adminId = h.run(
    `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
     VALUES ('adm_gift1', 'Ada', 'ada@example.com', 'active', ?, ?)`,
    NOW,
    NOW,
  )
  const { code } = await createGiftCard(h.platform, {
    amount: 1000,
    currency: "USD",
    channelId,
    createdBy: adminId,
    now: NOW,
  })
  return { h, customer, code }
}

const WRONG = "AAAA-BBBB-CCCC-DDDD"

describe("shop account gift card redeem", () => {
  it("rate limits the 6th wrong code", async () => {
    const { customer } = await setup()
    for (let i = 0; i < 5; i++) {
      const res = await customer.call("shop/account/giftCards/redeem", { code: WRONG })
      expect(res.status).toBe(400)
    }
    const blocked = await customer.call("shop/account/giftCards/redeem", { code: WRONG })
    expect(blocked.status).toBe(429)
    expect(blocked.json).toMatchObject({ code: "RATE_LIMITED" })
  })

  it("still redeems a correct code under the limit; every attempt counts", async () => {
    const { customer, code } = await setup()
    for (let i = 0; i < 4; i++) {
      await customer.call("shop/account/giftCards/redeem", { code: WRONG })
    }
    const ok = await customer.call("shop/account/giftCards/redeem", { code })
    expect(ok.status).toBe(200)
    expect(ok.json).toMatchObject({ balance: 1000, currency: "USD" })
    const sixth = await customer.call("shop/account/giftCards/redeem", { code: WRONG })
    expect(sixth.status).toBe(429)
  })

  it("lets only five of many parallel guesses through", async () => {
    const { customer } = await setup()
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        customer.call("shop/account/giftCards/redeem", { code: WRONG }),
      ),
    )
    expect(results.filter((r) => r.status === 400)).toHaveLength(5)
    expect(results.filter((r) => r.status === 429)).toHaveLength(3)
  })
})
