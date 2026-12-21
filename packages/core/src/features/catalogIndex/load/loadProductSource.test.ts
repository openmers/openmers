import { openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { buildIndex } from "../build/buildProductView"
import { loadProductSource } from "./loadProductSource"

const NOW = 1_700_000_000_000

function seed(db: Database.Database) {
  const run = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  const channel = (code: string) =>
    run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at,
         updated_at) VALUES (?, ?, 'USD', '["USD"]', '["en"]', ?, ?)`,
      `chn_${code}`,
      code,
      NOW,
      NOW,
    )
  const ch1 = channel("one")
  const ch2 = channel("two")
  const tax = run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('std', 'std', ?, ?)",
    NOW,
    NOW,
  )
  const product = run(
    "INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_1', ?, ?)",
    NOW,
    NOW,
  )
  run(
    `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
     VALUES (?, 'en', 'Pen', 'pen', ?, ?)`,
    product,
    NOW,
    NOW,
  )
  const variant = run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at,
       updated_at) VALUES ('var_1', ?, 'PEN-1', ?, ?, ?)`,
    product,
    tax,
    NOW,
    NOW,
  )
  for (const channelId of [ch1, ch2]) {
    run(
      "INSERT INTO product_channels (product_id, channel_id, created_at) VALUES (?, ?, ?)",
      product,
      channelId,
      NOW,
    )
    run(
      "INSERT INTO variant_channels (variant_id, channel_id, created_at) VALUES (?, ?, ?)",
      variant,
      channelId,
      NOW,
    )
  }
  const location = (publicId: string) =>
    run(
      "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
      publicId,
      publicId,
      NOW,
      NOW,
    )
  const loc1 = location("loc_1")
  const loc2 = location("loc_2")
  for (const [channelId, locationId] of [
    [ch1, loc1],
    [ch2, loc2],
  ] as const) {
    run(
      `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at,
         updated_at) VALUES (?, ?, 0, ?, ?)`,
      channelId,
      locationId,
      NOW,
      NOW,
    )
  }
  run(
    `INSERT INTO stock_levels (variant_id, location_id, on_hand, reserved, safety, created_at,
       updated_at) VALUES (?, ?, 3, 3, 0, ?, ?)`,
    variant,
    loc1,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO stock_levels (variant_id, location_id, on_hand, reserved, safety, created_at,
       updated_at) VALUES (?, ?, 10, 0, 0, ?, ?)`,
    variant,
    loc2,
    NOW,
    NOW,
  )
}

it("counts only channels' own warehouses when building per-channel stock buckets", async () => {
  const db = openTestDb()
  try {
    seed(db)
    const loaded = await loadProductSource(sqlitePlatform(db).db, "prod_1")
    expect(loaded?.source).not.toBeNull()
    const built = buildIndex(loaded!.source!)
    expect(built.rows.map((r) => [r.channelId, r.stockBucket])).toEqual([
      [1, "out"],
      [2, "in_stock"],
    ])
  } finally {
    db.close()
  }
})

it("leaves inactive warehouses out of the stock bucket", async () => {
  const db = openTestDb()
  try {
    seed(db)
    db.prepare("UPDATE stock_locations SET active = 0 WHERE public_id = 'loc_2'").run()
    const source = (await loadProductSource(sqlitePlatform(db).db, "prod_1"))?.source
    if (!source) throw new Error("source missing")
    const built = buildIndex(source)
    expect(built.rows.map((r) => [r.channelId, r.stockBucket])).toEqual([
      [1, "out"],
      [2, "out"],
    ])
  } finally {
    db.close()
  }
})

it("indexes the default list's price only while the list is live", async () => {
  const db = openTestDb()
  try {
    seed(db)
    db.prepare(
      `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
         created_at, updated_at) VALUES ('pl_base', 'Base', 1, 'USD', 'base', 0, 1, ?, ?)`,
    ).run(NOW, NOW)
    db.prepare(
      `INSERT INTO prices (price_list_id, variant_id, amount, currency, created_at, updated_at)
       VALUES (1, 1, 1000, 'USD', ?, ?)`,
    ).run(NOW, NOW)
    db.prepare("UPDATE channels SET default_price_list_id = 1 WHERE id = 1").run()
    const window = (startsAt: number | null, endsAt: number | null, status = "active") =>
      db
        .prepare("UPDATE price_lists SET starts_at = ?, ends_at = ?, status = ? WHERE id = 1")
        .run(startsAt, endsAt, status)
    const amounts = async () =>
      (await loadProductSource(sqlitePlatform(db).db, "prod_1", NOW))?.source?.prices.map(
        (p) => p.amount,
      )

    expect(await amounts()).toEqual([1000])
    window(NOW, NOW + 1)
    expect(await amounts()).toEqual([1000])
    window(NOW + 1, null)
    expect(await amounts()).toEqual([])
    window(null, NOW)
    expect(await amounts()).toEqual([])
    window(null, null, "expired")
    expect(await amounts()).toEqual([])
  } finally {
    db.close()
  }
})
