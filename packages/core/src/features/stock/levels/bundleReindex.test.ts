import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { adjustStock } from "./adjustStock"
import { setStock } from "./setStock"

const NOW = 1_700_000_000_000

function setup(db: Database.Database) {
  const run = (text: string, ...args: unknown[]) =>
    Number(db.prepare(text).run(...args).lastInsertRowid)
  const channel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at,
       updated_at) VALUES ('chn_1', 'c1', 'USD', '["USD"]', '["en"]', ?, ?)`,
    NOW,
    NOW,
  )
  const otherChannel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at,
       updated_at) VALUES ('chn_2', 'c2', 'USD', '["USD"]', '["en"]', ?, ?)`,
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
  const base = run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at,
       updated_at) VALUES ('var_1', ?, 'SKU-1', ?, ?, ?)`,
    product("prod_1"),
    tax,
    NOW,
    NOW,
  )
  // a two-pack of var_1 on another product
  run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, base_variant_id,
       unit_factor, created_at, updated_at) VALUES ('var_pack', ?, 'PACK', ?, ?, 2, ?, ?)`,
    product("prod_pack"),
    tax,
    base,
    NOW,
    NOW,
  )
  /** A warehouse, linked to the writing channel unless `channels` says otherwise. */
  const location = (
    publicId: string,
    opts: { channels?: readonly number[]; active?: boolean } = {},
  ) => {
    const id = run(
      "INSERT INTO stock_locations (public_id, name, active, created_at, updated_at) VALUES (?, 'W', ?, ?, ?)",
      publicId,
      opts.active === false ? 0 : 1,
      NOW,
      NOW,
    )
    for (const linked of opts.channels ?? [channel]) {
      run(
        `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
         VALUES (?, ?, 0, ?, ?)`,
        linked,
        id,
        NOW,
        NOW,
      )
    }
  }
  const ctx = {
    platform: sqlitePlatform(db),
    channel: { id: channel },
    actor: { type: "admin", id: 1, permissions: new Set(["stock:write"]) },
    now: NOW,
    requestId: "req_b",
    lang: "en",
  } as unknown as Parameters<typeof adjustStock>[0]
  const jobs = () => {
    const out = db
      .prepare("SELECT json_extract(payload, '$.product') FROM outbox WHERE kind = 'reindex'")
      .pluck()
      .all()
    db.prepare("DELETE FROM outbox WHERE kind = 'reindex'").run()
    return out
  }
  const lowEvents = () =>
    db
      .prepare("SELECT json_extract(payload, '$.channel') FROM outbox WHERE event = 'stock.low'")
      .pluck()
      .all()
  return { ctx, jobs, location, lowEvents, channel, otherChannel }
}

describeOnTargets("stock writes reindex bundles", (getDb) => {
  it("reindexes a bundle built on the written variant when its own bucket changes", async () => {
    const { ctx, jobs, location } = setup(getDb())
    location("loc_1")
    const target = { variantPublicId: "var_1", locationPublicId: "loc_1", thresholds: { low: 2 } }

    // base 0 → 1 (out → low), pack floor(1 / 2) = 0 stays out
    await adjustStock(ctx, { ...target, delta: 1 })
    expect(jobs()).toEqual(["prod_1"])
    // base 1 → 2 stays low, pack 0 → 1 (out → low)
    await adjustStock(ctx, { ...target, delta: 1 })
    expect(jobs()).toEqual(["prod_pack"])
    // base 2 → 4 (low → in stock), pack 1 → 2 stays low
    await setStock(ctx, { ...target, onHand: 4 })
    expect(jobs()).toEqual(["prod_1"])
    // base 4 → 6 stays in stock, pack 2 → 3 (low → in stock)
    await setStock(ctx, { ...target, onHand: 6 })
    expect(jobs()).toEqual(["prod_pack"])
  })

  it("reads the bucket over the channel's active linked warehouses only", async () => {
    const { ctx, jobs, location } = setup(getDb())
    location("loc_far", { channels: [] })
    location("loc_off", { active: false })
    location("loc_b")
    const at = (locationPublicId: string) => ({
      variantPublicId: "var_1",
      locationPublicId,
      thresholds: { low: 2 },
    })
    // stock outside the channel's sellable warehouses never moves its bucket
    await setStock(ctx, { ...at("loc_far"), onHand: 1000 })
    await setStock(ctx, { ...at("loc_off"), onHand: 1000 })
    expect(jobs()).toEqual([])
    // the channel's only sellable warehouse goes 0 → 1 → 0: out → low → out
    await adjustStock(ctx, { ...at("loc_b"), delta: 1 })
    expect(jobs()).toEqual(["prod_1"])
    await adjustStock(ctx, { ...at("loc_b"), delta: -1 })
    expect(jobs()).toEqual(["prod_1"])
  })

  it("reindexes and alerts when any channel selling from the warehouse crosses", async () => {
    const { ctx, jobs, location, lowEvents, channel, otherChannel } = setup(getDb())
    location("loc_a", { channels: [channel] })
    location("loc_shared", { channels: [channel, otherChannel] })
    location("loc_b_only", { channels: [otherChannel] })
    const at = (locationPublicId: string) => ({
      variantPublicId: "var_1",
      locationPublicId,
      thresholds: { low: 2 },
    })
    await setStock(ctx, { ...at("loc_a"), onHand: 100 })
    jobs()
    // written while in channel 1, the warehouse only sells for channel 2 (stored threshold 5):
    // base 0 → 10 (out → in stock), two-pack 0 → 5 (out → low)
    await setStock(ctx, { ...at("loc_b_only"), onHand: 10 })
    expect(jobs()).toEqual(["prod_1", "prod_pack"])
    // shared: channel 1 stays put (base 100 → 103, pack 50 → 51); only channel 2's pack leaves low
    await adjustStock(ctx, { ...at("loc_shared"), delta: 3 })
    expect(jobs()).toEqual(["prod_pack"])
    // channel 2 drops 13 → 3 (base and pack go low) and crosses its threshold: one alert for it
    await setStock(ctx, { ...at("loc_b_only"), onHand: 0 })
    expect(jobs()).toEqual(["prod_1", "prod_pack"])
    expect(lowEvents()).toEqual([otherChannel])
  })
})
