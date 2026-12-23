import { describe, expect, it } from "vitest"
import { NOW } from "../products/__testing__/harness"
import { scopedAdmin } from "../products/__testing__/scopedAdmin"

describe("back-in-stock demand under a products record policy", () => {
  it("lists only waiting requests for in-policy variants", async () => {
    const { h, scoped, owner, ownerCookie, visible, hidden } = await scopedAdmin(["stock:read"])
    const enable = await h.call("backInStock/settings/update", { enabled: true }, ownerCookie)
    expect(enable.status).toBe(200)
    const insert = h.sqlite.write.prepare(
      `INSERT INTO bia_back_in_stock_subscriptions (channel_id, variant_id, email, locale, created_at, confirmed_at)
       VALUES ((SELECT id FROM channels WHERE public_id = 'chn_main'),
         (SELECT id FROM product_variants WHERE public_id = ?), 'a@example.com', 'en', ?, 1)`,
    )
    insert.run(visible.variant, NOW)
    insert.run(hidden.variant, NOW)

    const json = { limit: 10 }
    const res = await scoped.backInStock.subscriptions.demand.$post({ json })
    expect(res.status).toBe(200)
    const { items } = (await res.json()) as { items: { variantId: string }[] }
    expect(items.map((i) => i.variantId)).toEqual([visible.variant])
    const all = (await (await owner.backInStock.subscriptions.demand.$post({ json })).json()) as {
      items: unknown[]
    }
    expect(all.items).toHaveLength(2)
  })
})
