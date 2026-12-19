import { openTestDb } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import { bulkTagOrders } from "./bulk"
import { addOrderTag, removeOrderTag } from "./mutations"
import { ORDER_TAG_LIMIT } from "./normalize"
import { listOrderTags } from "./read"
import { OrderTagError } from "./types"

const NOW = 1_700_000_000_000

async function setup() {
  const conn = openTestDb()
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_tags", code: "main", domain: "shop.test" },
    NOW,
  )
  const channel = (await loadChannels(platform))[0]
  if (!channel) throw new Error("channel missing")
  const run = (text: string, ...args: unknown[]) => conn.prepare(text).run(...args).lastInsertRowid
  const adminId = Number(
    run(
      `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
       VALUES ('adm_otag', 'Ada', 'ada-otag@example.com', 'active', ?, ?)`,
      NOW,
      NOW,
    ),
  )
  const payment = run(
    `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
     VALUES ('pm_otag', 'pm_otag', 0, 'manual', ?, ?)`,
    NOW,
    NOW,
  )
  const customer = run(
    `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
     VALUES ('cus_otag', 'otag@example.com', 'otag@example.com', 'checkout', ?, ?)`,
    NOW,
    NOW,
  )
  const order = (publicId: string, number: string) => {
    const reservation = run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
         payment_method_id, status, expires_at, created_at, updated_at)
       VALUES (?, 0, ?, '{}', ?, 'settled', ?, ?, ?)`,
      `rsv_${publicId}`,
      channel.id,
      payment,
      NOW,
      NOW,
      NOW,
    )
    return run(
      `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
         subtotal_net, tax_total, total_gross, discount_total, shipping_total, payment_status,
         lang, state, placed_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'USD', 1000, 200, 1200, 0, 0, 'awaiting', 'en', 'placed', ?, ?)`,
      publicId,
      number,
      channel.id,
      customer,
      reservation,
      NOW,
      NOW,
    )
  }
  const first = order("ord_otag_a", "2026-1")
  order("ord_otag_b", "2026-2")
  const ctx = {
    platform,
    now: NOW,
    actor: { type: "admin" as const, id: adminId, permissions: new Set<string>() },
    requestId: "req_otag",
    channelId: channel.id,
  }
  const auditCount = (action: string) =>
    (conn
      .prepare("SELECT count(*) FROM audit_log WHERE action = ?")
      .pluck()
      .get(action) as number) ?? 0
  return { conn, ctx, first, auditCount }
}

describe("order tags", () => {
  it("trims and lowercases, is idempotent and audits only real changes", async () => {
    const { ctx, auditCount } = await setup()
    const add = (tag: string) => addOrderTag(ctx, { orderPublicId: "ord_otag_a", tag })

    expect((await add("  URGENT  ")).added).toBe(true)
    expect((await add("urgent")).added).toBe(false)
    expect(await listOrderTags(ctx.platform, 1)).toEqual(["urgent"])
    expect(auditCount("orders:tag.add")).toBe(1)

    expect(
      (await removeOrderTag(ctx, { orderPublicId: "ord_otag_a", tag: "URGENT" })).removed,
    ).toBe(true)
    expect(
      (await removeOrderTag(ctx, { orderPublicId: "ord_otag_a", tag: "urgent" })).removed,
    ).toBe(false)
    expect(auditCount("orders:tag.remove")).toBe(1)
  })

  it("caps an order at 20 tags and rejects an empty or too-long tag", async () => {
    const { ctx } = await setup()
    for (let i = 0; i < ORDER_TAG_LIMIT; i++) {
      await addOrderTag(ctx, { orderPublicId: "ord_otag_a", tag: `t${i}` })
    }
    await expect(
      addOrderTag(ctx, { orderPublicId: "ord_otag_a", tag: "one-too-many" }),
    ).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" })
    await expect(
      addOrderTag(ctx, { orderPublicId: "ord_otag_a", tag: "x".repeat(65) }),
    ).rejects.toBeInstanceOf(OrderTagError)
    await expect(
      addOrderTag(ctx, { orderPublicId: "ord_otag_a", tag: "   " }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("keeps the tag cap when a row is added between the check and the insert", async () => {
    const { conn, ctx } = await setup()
    const orderId = Number(
      conn.prepare("SELECT id FROM orders WHERE public_id = 'ord_otag_a'").pluck().get(),
    )
    const insert = conn.prepare(
      "INSERT INTO order_tags (order_id, tag, created_at) VALUES (?, ?, ?)",
    )
    for (let i = 0; i < ORDER_TAG_LIMIT - 1; i += 1) insert.run(orderId, `s${i}`, NOW)
    let injected = false
    const racing = {
      ...ctx,
      platform: {
        ...ctx.platform,
        atomic: async (statements: Parameters<typeof ctx.platform.atomic>[0]) => {
          if (!injected) {
            injected = true
            insert.run(orderId, "racer", NOW)
          }
          return ctx.platform.atomic(statements)
        },
      },
    }
    await expect(
      addOrderTag(racing, { orderPublicId: "ord_otag_a", tag: "overflow" }),
    ).rejects.toMatchObject({ code: "LIMIT_EXCEEDED" })
    expect(
      conn.prepare("SELECT count(*) FROM order_tags WHERE order_id = ?").pluck().get(orderId),
    ).toBe(ORDER_TAG_LIMIT)
  })

  it("treats an order outside the channel as NOT_FOUND", async () => {
    const { ctx } = await setup()
    await expect(
      addOrderTag(
        { ...ctx, channelId: ctx.channelId + 1 },
        { orderPublicId: "ord_otag_a", tag: "vip" },
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  it("bulk adds and removes with changed/unchanged/missing counts and one audit row", async () => {
    const { ctx, auditCount } = await setup()
    const orderIds = ["ord_otag_a", "ord_otag_b", "ord_unknown"]
    const added = await bulkTagOrders(ctx, { tag: "VIP", action: "add", orderIds })
    expect(added).toEqual({ changed: 2, unchanged: 0, missing: 1, skipped: 0 })
    expect(await listOrderTags(ctx.platform, 1)).toEqual(["vip"])
    expect(await listOrderTags(ctx.platform, 2)).toEqual(["vip"])

    const again = await bulkTagOrders(ctx, { tag: "vip", action: "add", orderIds })
    expect(again).toEqual({ changed: 0, unchanged: 2, missing: 1, skipped: 0 })
    const removed = await bulkTagOrders(ctx, { tag: "vip", action: "remove", orderIds })
    expect(removed).toEqual({ changed: 2, unchanged: 0, missing: 1, skipped: 0 })
    expect(auditCount("orders:tag.bulk_add")).toBe(1)
    expect(auditCount("orders:tag.bulk_remove")).toBe(1)

    await expect(
      bulkTagOrders(ctx, {
        tag: "vip",
        action: "add",
        orderIds: Array.from({ length: 101 }, (_, i) => `ord_${i}`),
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })
})
