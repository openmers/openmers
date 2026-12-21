import { type Ctx, createPromotion, loadChannels, setPromotionChannels } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, NOW } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("checkout reserve per-customer promotion", () => {
  it("prices a guest with the request e-mail, so a used-up promotion drops instead of failing", async () => {
    const h = await commerceHarness(closers)
    const [channel] = await loadChannels(h.platform)
    if (!channel) throw new Error("no channel")
    const ctx = {
      platform: h.platform,
      channel,
      actor: { type: "admin", id: 1, permissions: new Set() },
      now: NOW,
      requestId: "seed",
    } as unknown as Ctx
    const promo = await createPromotion(ctx, {
      name: "Once per buyer",
      perCustomerLimit: 1,
      conditions: [],
      actions: [{ code: "linePercent", args: { bp: 1000 } }],
    })
    await setPromotionChannels(ctx, { publicId: promo.publicId, channelIds: [channel.publicId] })

    const checkout = async (key: string) => {
      const c = h.client()
      await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
      return c.call(
        "shop/checkout/reserve",
        { paymentMethod: "cod", email: "Once@Example.com" },
        { "idempotency-key": key },
      )
    }

    const first = await checkout("per-customer-1")
    expect(first.status).toBe(200)
    const second = await checkout("per-customer-2")
    expect(second.status).toBe(200)
    const totals = h.sqlite.write
      .prepare("SELECT total_gross FROM orders ORDER BY id")
      .pluck()
      .all() as number[]
    expect(totals).toEqual([900, 1000])
  })
})
