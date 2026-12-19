import { describeOnTargets, seedProducts } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { type SQL, sql } from "drizzle-orm"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels"
import { insertCustomer, NOW } from "../customers/merge/__testing__/seed"
import { WISHLIST_LIMIT } from "./items"
import { wishlistMergeStatements } from "./merge"

type Row = { productId: number; variantId: number | null; createdAt: number }

async function setup(conn: Database.Database) {
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_main", code: "main", domain: "shop.test" },
    NOW,
  )
  const channelId = conn
    .prepare("SELECT id FROM channels WHERE code = 'main'")
    .pluck()
    .get() as number
  seedProducts(conn, { channelId, count: WISHLIST_LIMIT + 5 })
  const productIds = conn.prepare("SELECT id FROM products ORDER BY id").pluck().all() as number[]
  const variants = conn
    .prepare("SELECT id, product_id AS productId FROM product_variants ORDER BY id")
    .all() as { id: number; productId: number }[]
  const keep = insertCustomer(conn, { channelIds: [channelId] }).id
  const merge = insertCustomer(conn, { channelIds: [channelId] }).id
  const insert = conn.prepare(
    "INSERT INTO bia_wishlist_items (channel_id, customer_id, product_id, variant_id, created_at) VALUES (?, ?, ?, ?, ?)",
  )
  const add = (customerId: number, row: Row) =>
    insert.run(channelId, customerId, row.productId, row.variantId, row.createdAt)
  const rows = (customerId: number) =>
    conn
      .prepare(
        "SELECT product_id AS productId, variant_id AS variantId, created_at AS createdAt FROM bia_wishlist_items WHERE customer_id = ? ORDER BY product_id, coalesce(variant_id, 0)",
      )
      .all(customerId) as Row[]
  const run = (ok: SQL = sql`1 = 1`) =>
    platform.atomic(wishlistMergeStatements(platform.db, { keepId: keep, mergeId: merge }, ok))
  return { productIds, variants, keep, merge, add, rows, run }
}

describeOnTargets("wishlist merge", (getDb) => {
  it("keeps the keeper's row on duplicates and treats a variant as a distinct item", async () => {
    const s = await setup(getDb())
    const [a, b] = s.productIds as [number, number]
    const v = s.variants.find((row) => row.productId === a) as { id: number }
    s.add(s.keep, { productId: a, variantId: null, createdAt: NOW + 5 })
    s.add(s.merge, { productId: a, variantId: null, createdAt: NOW })
    s.add(s.merge, { productId: a, variantId: v.id, createdAt: NOW + 1 })
    s.add(s.merge, { productId: b, variantId: null, createdAt: NOW + 2 })

    await s.run()

    expect(s.rows(s.keep)).toEqual([
      { productId: a, variantId: null, createdAt: NOW + 5 },
      { productId: a, variantId: v.id, createdAt: NOW + 1 },
      { productId: b, variantId: null, createdAt: NOW + 2 },
    ])
    expect(s.rows(s.merge)).toEqual([])
  })

  it("moves the oldest rows first when only some fit, ties broken by insert order", async () => {
    const s = await setup(getDb())
    const ids = s.productIds
    for (let i = 0; i < WISHLIST_LIMIT - 1; i++) {
      s.add(s.keep, { productId: ids[i] as number, variantId: null, createdAt: NOW + i })
    }
    const p = (i: number) => ids[WISHLIST_LIMIT + i] as number
    // Inserted newest first, so id order is the reverse of age for the first three.
    s.add(s.merge, { productId: p(0), variantId: null, createdAt: NOW + 30 })
    s.add(s.merge, { productId: p(1), variantId: null, createdAt: NOW + 20 })
    s.add(s.merge, { productId: p(2), variantId: null, createdAt: NOW + 10 })
    s.add(s.merge, { productId: p(3), variantId: null, createdAt: NOW + 10 })

    await s.run()

    const kept = s.rows(s.keep).map((row) => row.productId)
    expect(kept).toHaveLength(WISHLIST_LIMIT)
    expect(kept).toContain(p(2))
    for (const skipped of [p(0), p(1), p(3)]) expect(kept).not.toContain(skipped)
    expect(s.rows(s.merge)).toEqual([])
  })

  it("moves nothing when the keeper is already full", async () => {
    const s = await setup(getDb())
    for (let i = 0; i < WISHLIST_LIMIT; i++) {
      s.add(s.keep, { productId: s.productIds[i] as number, variantId: null, createdAt: NOW })
    }
    s.add(s.merge, {
      productId: s.productIds[WISHLIST_LIMIT] as number,
      variantId: null,
      createdAt: NOW - 1,
    })

    await s.run()

    expect(s.rows(s.keep)).toHaveLength(WISHLIST_LIMIT)
    expect(s.rows(s.keep).map((row) => row.productId)).not.toContain(s.productIds[WISHLIST_LIMIT])
    expect(s.rows(s.merge)).toEqual([])
  })

  it("does nothing when the guard condition is false", async () => {
    const s = await setup(getDb())
    const row = { productId: s.productIds[0] as number, variantId: null, createdAt: NOW }
    s.add(s.merge, row)

    await s.run(sql`1 = 0`)

    expect(s.rows(s.keep)).toEqual([])
    expect(s.rows(s.merge)).toEqual([row])
  })
})
