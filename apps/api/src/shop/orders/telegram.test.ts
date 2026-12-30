import { setSecret } from "@openmers/core"
import { afterEach, expect, it } from "vitest"
import { commerceHarness, NOW } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

it("offers order messages on Telegram and shows the bot to whoever ticked the box", async () => {
  const h = await commerceHarness(closers)
  const offered = async () => (await h.client().call("shop/checkout/fields")).json.telegram
  const buy = async (consents: string[]) => {
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const { json } = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", email: "g@example.com", consents },
      { "idempotency-key": `telegram-key-${consents.length}` },
    )
    return (await c.call("shop/orders/guest", { token: json.guestToken })).json.order.telegram
  }
  expect(await offered()).toBe(false)
  h.run(
    `INSERT INTO telegram_bots (channel_id, bot_id, username, name, created_at, updated_at)
     SELECT id, '7', 'shop_bot', 'Shop', 1, 1 FROM channels`,
  )
  expect(await offered()).toBe(true)
  expect(await buy([])).toBeNull()
  await setSecret(
    h.platform,
    { scope: "channel", scopeId: Number(h.one("SELECT id FROM channels")), key: "telegram.token" },
    "123456789:test-key",
    NOW,
    { type: "system" },
  )
  expect(await buy(["order_telegram"])).toMatchObject({
    on: false,
    url: expect.stringMatching(/^https:\/\/t\.me\/shop_bot\?start=ord_/),
  })
})
