import { openTestDb } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { createProduct } from "../catalog/products/createProduct"
import { listProducts } from "../catalog/products/queries/listProducts"
import { createDefaultChannel, loadChannels } from "../channels"
import { createCollection } from "../collections/admin/createCollection"
import { listCollections } from "../collections/admin/listCollections"
import { listAdminCustomers } from "../customers/admin/listCustomers"
import { listOrders } from "../orders/queries/listOrders"
import { createPage } from "../pages/createPage"
import { listPages } from "../pages/listPages"
import { sqlitePlatform } from "./sqlitePlatform"

const NOW = 1_700_000_000_000
const MATCHES = 7
const LIMIT = 5

/** Seeds seven matching rows in each admin search group on one channel. */
async function seed() {
  const conn = openTestDb()
  const p = sqlitePlatform(conn)
  await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
  const channel = (await loadChannels(p)).find((row) => row.publicId === "chn_main")
  if (!channel) throw new Error("missing channel")
  const run = (sql: string, ...args: unknown[]) =>
    Number(conn.prepare(sql).run(...args).lastInsertRowid)

  const actor = {
    type: "admin" as const,
    id: 1,
    permissions: new Set([
      "products:read",
      "products:write",
      "pages:read",
      "pages:write",
      "orders:read",
      "customers:read",
    ]),
  }
  const ctx = {
    platform: p,
    channel,
    actor,
    now: NOW,
    requestId: "req_global_search",
    lang: "en",
  }
  run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard','Standard',?,?)",
    NOW,
    NOW,
  )

  for (let i = 0; i < MATCHES; i++) {
    await createProduct(ctx, {
      translations: [{ lang: "en", name: `Needle Product ${i}`, slug: `needle-product-${i}` }],
      variants: [{ sku: `NEEDLE-P${i}`, taxCategoryCode: "standard" }],
    })
    await createCollection(ctx, {
      translations: [{ lang: "en", name: `Needle Collection ${i}` }],
    })
    await createPage(ctx, {
      translations: [{ lang: "en", title: `Needle Page ${i}`, slug: `needle-page-${i}` }],
    })

    const customerId = run(
      `INSERT INTO customers (public_id, email, email_normalized, first_name, source, created_at, updated_at)
       VALUES (?, ?, ?, 'Needle', 'checkout', ?, ?)`,
      `cus_search_${i}`,
      `needle${i}@example.com`,
      `needle${i}@example.com`,
      NOW,
      NOW,
    )
    run(
      "INSERT INTO customer_channels (customer_id, channel_id, created_at) VALUES (?, ?, ?)",
      customerId,
      channel.id,
      NOW,
    )
  }

  const paymentId = run(
    `INSERT INTO payment_methods (code, name, position, handler_code, created_at, updated_at)
     VALUES ('manual', 'Manual', 0, 'manual', ?, ?)`,
    NOW,
    NOW,
  )
  for (let i = 0; i < MATCHES; i++) {
    const reservationId = run(
      `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot, payment_method_id,
         status, expires_at, created_at, updated_at) VALUES (?, 0, ?, '{}', ?, 'settled', ?, ?, ?)`,
      `rsv_search_${i}`,
      channel.id,
      paymentId,
      NOW,
      NOW,
      NOW,
    )
    const customerId = conn
      .prepare("SELECT id FROM customers WHERE public_id = ?")
      .pluck()
      .get(`cus_search_${i}`) as number
    run(
      `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
         subtotal_net, tax_total, total_gross, discount_total, shipping_total, payment_status, lang,
         placed_at, updated_at) VALUES (?, ?, ?, ?, ?, 'USD', 3000, 600, 3600, 0, 0, 'paid', 'en', ?, ?)`,
      `ord_search_${i}`,
      `NEEDLE-${i}`,
      channel.id,
      customerId,
      reservationId,
      NOW - i,
      NOW,
    )
  }

  return { conn, p, ctx }
}

describe("admin global search core groups", () => {
  it("matches and caps each group at five", async () => {
    const { p, ctx } = await seed()

    const products = await listProducts(ctx, { q: "needle", limit: LIMIT })
    expect(products.items).toHaveLength(LIMIT)
    expect(products.items.every((item) => item.name.includes("Needle"))).toBe(true)

    const orders = await listOrders(p, { channelId: ctx.channel.id, q: "NEEDLE", limit: LIMIT })
    expect(orders.items).toHaveLength(LIMIT)
    expect(orders.items.every((item) => item.number.startsWith("NEEDLE-"))).toBe(true)

    const customers = await listAdminCustomers(p, {
      channelId: ctx.channel.id,
      q: "needle",
      limit: LIMIT,
    })
    expect(customers.items).toHaveLength(LIMIT)
    expect(customers.items.every((item) => item.email.includes("needle"))).toBe(true)

    const collections = await listCollections(ctx, { q: "needle", limit: LIMIT })
    expect(collections.items).toHaveLength(LIMIT)
    expect(collections.items.every((item) => item.name.includes("Needle"))).toBe(true)
    expect(
      (await listCollections(ctx, { q: "needle-collection-6", limit: LIMIT })).items.map(
        (item) => item.publicId,
      ),
    ).toHaveLength(1)

    const pages = await listPages(ctx, { q: "needle", limit: LIMIT })
    expect(pages.items).toHaveLength(LIMIT)
    expect(pages.items.every((item) => item.title.includes("Needle"))).toBe(true)
    expect(
      (await listPages(ctx, { q: "needle-page-6", limit: LIMIT })).items.map(
        (item) => item.publicId,
      ),
    ).toHaveLength(1)
  })
})
