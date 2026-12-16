import {
  BESTSELLER_WINDOW_DAYS,
  createProduct,
  refreshSalesRanks,
  reindexProduct,
} from "@openmers/core"
import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

describe("shop catalog best selling sort", () => {
  it("ranks placed orders by quantity, skips cancelled, unsold last, cursor pages", async () => {
    const h = await harness()
    const ctx = {
      platform: h.platform,
      channel: h.channel,
      actor: { type: "admin" as const, id: 1, permissions: new Set(["products:write"]) },
      now: NOW,
      requestId: "req_sales",
      lang: "en",
    }
    const floor = await createProduct(ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Floor Lamp", slug: "floor-lamp" }],
      variants: [{ sku: "LAMP-2", taxCategoryCode: "std" }],
    })
    const never = await createProduct(ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Wall Lamp", slug: "wall-lamp" }],
      variants: [{ sku: "LAMP-3", taxCategoryCode: "std" }],
    })
    const variant = (publicId: string) =>
      Number(
        h.sqlite.write
          .prepare(
            `SELECT v.id FROM product_variants v JOIN products p ON p.id = v.product_id
             WHERE p.public_id = ? ORDER BY v.id LIMIT 1`,
          )
          .pluck()
          .get(publicId),
      )
    const payment = Number(
      h.sqlite.write
        .prepare(
          `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
           VALUES ('pm_sales', 'pm_sales', 0, 'manual', ?, ?)`,
        )
        .run(NOW, NOW).lastInsertRowid,
    )
    const customer = Number(
      h.sqlite.write
        .prepare(
          `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
           VALUES ('cus_sales', 'sales@example.com', 'sales@example.com', 'checkout', ?, ?)`,
        )
        .run(NOW, NOW).lastInsertRowid,
    )
    let orderNo = 0
    const sell = (publicId: string, quantity: number, state = "placed", placedAt = NOW) => {
      orderNo += 1
      const reservation = Number(
        h.sqlite.write
          .prepare(
            `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot,
               payment_method_id, status, expires_at, created_at, updated_at)
             VALUES (?, 0, ?, '{}', ?, 'settled', ?, ?, ?)`,
          )
          .run(`rsv_sales_${orderNo}`, h.channel.id, payment, NOW, NOW, NOW).lastInsertRowid,
      )
      const order = Number(
        h.sqlite.write
          .prepare(
            `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id,
               currency, subtotal_net, tax_total, total_gross, discount_total, shipping_total,
               payment_status, lang, state, placed_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 'USD', 1000, 200, 1200, 0, 0, 'awaiting', 'en', ?, ?, ?)`,
          )
          .run(
            `ord_sales_${orderNo}`,
            `S-${orderNo}`,
            h.channel.id,
            customer,
            reservation,
            state,
            placedAt,
            NOW,
          ).lastInsertRowid,
      )
      const variantId = variant(publicId)
      h.sqlite.write
        .prepare(
          `INSERT INTO order_lines (public_id, order_id, variant_id, name, sku,
             unit_price_net, unit_price_gross, base_unit_price, quantity, stock_units)
           VALUES (?, ?, ?, 'line', 'sku', 1000, 1200, 1000, ?, ?)`,
        )
        .run(`oln_sales_${orderNo}`, order, variantId, quantity, quantity)
    }

    sell(floor.publicId, 5)
    sell(h.product, 2)
    sell(floor.publicId, 100, "cancelled")
    // older than the bestseller window: must not count
    sell(h.product, 50, "placed", NOW - (BESTSELLER_WINDOW_DAYS + 1) * 24 * 60 * 60 * 1000)
    await reindexProduct(h.platform, h.product)
    await reindexProduct(h.platform, floor.publicId)
    await reindexProduct(h.platform, never.publicId)
    await refreshSalesRanks(h.platform, NOW)
    // a later product reindex keeps the rank
    await reindexProduct(h.platform, floor.publicId)

    const sorted = async (input: Record<string, unknown> = {}) => {
      const res = await h.call("list", { sort: "sales", ...input })
      expect(res.status).toBe(200)
      return res.json as { items: { product: string }[]; nextCursor: string | null }
    }
    expect((await sorted()).items.map((item) => item.product)).toEqual([
      floor.publicId,
      h.product,
      never.publicId,
    ])

    const first = await sorted({ limit: 1 })
    expect(first.items.map((item) => item.product)).toEqual([floor.publicId])
    const second = await sorted({ limit: 1, cursor: first.nextCursor })
    expect(second.items.map((item) => item.product)).toEqual([h.product])
    const third = await sorted({ limit: 1, cursor: second.nextCursor })
    expect(third.items.map((item) => item.product)).toEqual([never.publicId])
    expect(third.nextCursor).toBeNull()
  })
})
