import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { isCrockfordBody } from "../../ids/crockford"
import { commitStock, releaseStock, reserveStock } from "./stockOps"

const NOW = 1_700_000_000_000

// One stock variant, a two-pack of it on another product, one warehouse linked to a channel.
// No threshold is stored, so the default low-stock threshold (5) applies.
function setup(db: Database.Database) {
  const run = (text: string, ...args: unknown[]) =>
    Number(db.prepare(text).run(...args).lastInsertRowid)
  const channel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at,
       updated_at) VALUES ('chn_1', 'c1', 'USD', '["USD"]', '["en"]', ?, ?)`,
    NOW,
    NOW,
  )
  const tax = run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('std', 'std', ?, ?)",
    NOW,
    NOW,
  )
  const product = (publicId: string) =>
    run(
      "INSERT INTO products (public_id, created_at, updated_at) VALUES (?, ?, ?)",
      publicId,
      NOW,
      NOW,
    )
  const variantId = run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at,
       updated_at) VALUES ('var_1', ?, 'SKU-1', ?, ?, ?)`,
    product("prod_1"),
    tax,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, base_variant_id,
       unit_factor, created_at, updated_at) VALUES ('var_pack', ?, 'PACK', ?, ?, 2, ?, ?)`,
    product("prod_pack"),
    tax,
    variantId,
    NOW,
    NOW,
  )
  const locationId = run(
    "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES ('loc_1', 'W', ?, ?)",
    NOW,
    NOW,
  )
  run(
    `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
     VALUES (?, ?, 0, ?, ?)`,
    channel,
    locationId,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO stock_levels (variant_id, location_id, on_hand, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    variantId,
    locationId,
    2,
    NOW,
    NOW,
  )
  const jobs = () => {
    const rows = db
      .prepare(
        "SELECT public_id, json_extract(payload, '$.product') AS product FROM outbox WHERE kind = 'reindex' ORDER BY id",
      )
      .all() as { public_id: string; product: string }[]
    db.prepare("DELETE FROM outbox WHERE kind = 'reindex'").run()
    for (const row of rows) {
      expect(row.public_id.startsWith("evt_") && isCrockfordBody(row.public_id.slice(4))).toBe(true)
    }
    return rows.map((r) => r.product)
  }
  const line = (quantity: number) => [{ variantId, locationId, quantity }]
  return { p: sqlitePlatform(db), jobs, line }
}

describeOnTargets("stock ops reindex the catalog bucket", (getDb) => {
  it("reserving the last unit flips the bucket to out; release flips it back", async () => {
    const { p, jobs, line } = setup(getDb())
    const ref = { type: "reservation", id: 1 } as const
    // base 2 → 1 stays low; the two-pack 1 → 0 goes out
    await reserveStock(p, line(1), ref, NOW)
    expect(jobs()).toEqual(["prod_pack"])
    // base 1 → 0: the last unit goes out
    await reserveStock(p, line(1), { type: "reservation", id: 2 }, NOW)
    expect(jobs()).toEqual(["prod_1"])
    // a reserve that does not fit writes no job
    await expect(reserveStock(p, line(1), { type: "reservation", id: 3 }, NOW)).rejects.toThrow()
    expect(jobs()).toEqual([])
    // release ref 2: base 0 → 1 (out → low)
    expect(await releaseStock(p, line(1), { type: "reservation", id: 2 }, NOW)).toBe(true)
    expect(jobs()).toEqual(["prod_1"])
    // a repeated release is a no-op and writes no job
    expect(await releaseStock(p, line(1), { type: "reservation", id: 2 }, NOW)).toBe(false)
    expect(jobs()).toEqual([])
    // release ref 1: base 1 → 2 stays low; the two-pack 0 → 1 (out → low)
    expect(await releaseStock(p, line(1), ref, NOW)).toBe(true)
    expect(jobs()).toEqual(["prod_pack"])
  })

  it("a commit leaves sellable and the bucket alone", async () => {
    const { p, jobs, line } = setup(getDb())
    const ref = { type: "order", id: 1 } as const
    await reserveStock(p, line(2), ref, NOW)
    expect(jobs()).toEqual(["prod_1", "prod_pack"])
    expect(await commitStock(p, line(2), ref, NOW)).toBe(true)
    expect(jobs()).toEqual([])
  })
})
