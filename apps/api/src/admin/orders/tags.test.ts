import { createAdminUser } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import {
  admin,
  commerceHarness,
  guestPurchase,
  type Harness,
  NOW,
} from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

let seq = 0

/** A second channel; seed it before any request so the channel registry sees it. */
function seedOtherChannel(h: Harness): number {
  h.run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, is_default,
       created_at, updated_at) VALUES ('chn_other', 'other', 'USD', '["USD"]', '["en"]', 0, ?, ?)`,
    NOW,
    NOW,
  )
  return h.one<number>("SELECT id FROM channels WHERE code = 'other'")
}

/** An admin whose only role is bound to the second channel, signed in on that channel. */
async function loginOtherChannel(h: Harness, channelId: number, permissions: string[]) {
  const email = `order-tag-${++seq}@example.com`
  const password = "order-tag-password-123"
  await createAdminUser(h.sqlite.write, {
    email,
    password,
    role: { code: `order_tag_admin_${seq}`, permissions, channelId },
    now: NOW,
  })
  const c = h.client()
  const headers = { "x-openmers-channel": "other" }
  expect((await c.call("admin/auth/login", { email, password }, headers)).status).toBe(200)
  return (path: string, input: unknown) => c.call(path, input, headers)
}

describe("admin order tags", () => {
  it("adds, removes, filters and bulk tags through the API", async () => {
    const h = await commerceHarness(closers)
    const { order } = await guestPurchase(h)
    const a = await admin(h)

    const added = await a.call("admin/orders/tags/add", { orderId: order.id, tag: " VIP " })
    expect(added.status).toBe(200)
    expect(added.json).toEqual({ ok: true, added: true })
    expect((await a.call("admin/orders/tags/add", { orderId: order.id, tag: "vip" })).json).toEqual(
      { ok: true, added: false },
    )

    const detail = await a.call("admin/orders/get", { id: order.id })
    expect(detail.json.order.tags).toEqual(["vip"])
    const filtered = await a.call("admin/orders/list", { tag: "VIP" })
    expect(filtered.json.items.map((o: { id: string }) => o.id)).toEqual([order.id])
    expect((await a.call("admin/orders/list", { tag: "other" })).json.items).toEqual([])

    const removed = await a.call("admin/orders/tags/remove", { orderId: order.id, tag: "vip" })
    expect(removed.json).toEqual({ ok: true, removed: true })

    const bulk = await a.call("admin/orders/tags/bulk", {
      tag: "urgent",
      action: "add",
      orderIds: [order.id],
    })
    expect(bulk.json).toEqual({ changed: 1, unchanged: 0, missing: 0, skipped: 0 })
    const bulkRemove = await a.call("admin/orders/tags/bulk", {
      tag: "urgent",
      action: "remove",
      orderIds: [order.id],
    })
    expect(bulkRemove.json).toEqual({ changed: 1, unchanged: 0, missing: 0, skipped: 0 })
  })

  it("a channel-bound admin cannot tag another channel's order, single or bulk", async () => {
    const h = await commerceHarness(closers)
    const other = seedOtherChannel(h)
    const { order } = await guestPurchase(h)
    await admin(h)
    const tagger = await loginOtherChannel(h, other, ["orders:read", "orders:write"])

    const single = await tagger("admin/orders/tags/add", { orderId: order.id, tag: "vip" })
    expect(single.status).toBe(404)
    const remove = await tagger("admin/orders/tags/remove", { orderId: order.id, tag: "vip" })
    expect(remove.status).toBe(404)
    const bulk = await tagger("admin/orders/tags/bulk", {
      tag: "vip",
      action: "add",
      orderIds: [order.id],
    })
    expect(bulk.status).toBe(404)
    expect(h.one<number>("SELECT count(*) FROM order_tags")).toBe(0)
    expect(h.one<number>("SELECT count(*) FROM audit_log WHERE entity_type = 'order_tag'")).toBe(0)
  })

  it("a reader without orders:write is refused", async () => {
    const h = await commerceHarness(closers)
    const other = seedOtherChannel(h)
    const { order } = await guestPurchase(h)
    await admin(h)
    const reader = await loginOtherChannel(h, other, ["orders:read"])
    expect((await reader("admin/orders/tags/add", { orderId: order.id, tag: "vip" })).status).toBe(
      403,
    )
  })
})
