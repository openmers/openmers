import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { linkedLowStockConfig, lowStockConfig } from "../notify/lowStock"
import { STOCK_LOW_STOCK_THRESHOLD_KEY } from "../settings"
import { reserveStatements } from "./reserveStatements"

const NOW = 1_700_000_000_000

// Channel 1 sells from loc_a and loc_shared; channel 2 only from loc_shared. 10 units in each.
function setup(db: Database.Database) {
  const run = (text: string, ...args: unknown[]) =>
    Number(db.prepare(text).run(...args).lastInsertRowid)
  const channel = (code: string, threshold: number) => {
    const id = run(
      `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at,
         updated_at) VALUES (?, ?, 'USD', '["USD"]', '["en"]', ?, ?)`,
      `chn_${code}`,
      code,
      NOW,
      NOW,
    )
    run(
      `INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at)
       VALUES ('channel', ?, ?, ?, ?, ?)`,
      id,
      STOCK_LOW_STOCK_THRESHOLD_KEY,
      JSON.stringify(threshold),
      NOW,
      NOW,
    )
    return id
  }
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
  const variant = run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at,
       updated_at) VALUES ('var_1', ?, 'SKU-1', ?, ?, ?)`,
    product,
    tax,
    NOW,
    NOW,
  )
  return { run, variant, channel }
}

describeOnTargets("reserve low-stock alerts", (getDb) => {
  const build = (thresholds: [number, number]) => {
    const db = getDb()
    const { run, variant, channel } = setup(db)
    const c1 = channel("c1", thresholds[0])
    const c2 = channel("c2", thresholds[1])
    const location = (publicId: string, channels: number[]) => {
      const id = run(
        "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES (?, 'W', ?, ?)",
        publicId,
        NOW,
        NOW,
      )
      for (const linked of channels) {
        run(
          `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at,
             updated_at) VALUES (?, ?, 0, ?, ?)`,
          linked,
          id,
          NOW,
          NOW,
        )
      }
      run(
        `INSERT INTO stock_levels (variant_id, location_id, on_hand, created_at, updated_at)
         VALUES (?, ?, 10, ?, ?)`,
        variant,
        id,
        NOW,
        NOW,
      )
      return id
    }
    const a = location("loc_a", [c1])
    const shared = location("loc_shared", [c1, c2])
    const p = sqlitePlatform(db)
    const line = (locationId: number, quantity: number) => ({
      variantId: variant,
      locationId,
      quantity,
    })
    const reserve = async (lines: ReturnType<typeof line>[], linked = true) => {
      const ids = lines.map((l) => l.locationId)
      const lowStock = linked
        ? await linkedLowStockConfig(p.db, c1, NOW, ids)
        : lowStockConfig(p.db, c1, NOW)
      await p.atomic(
        reserveStatements(lines, { type: "reservation", id: 1 }, NOW, undefined, lowStock),
      )
    }
    const lowEvents = () =>
      db
        .prepare("SELECT json_extract(payload, '$.channel') FROM outbox WHERE event = 'stock.low'")
        .pluck()
        .all()
    return { a, shared, c1, c2, line, reserve, lowEvents }
  }

  it("alerts the other channel selling from the reserved warehouse", async () => {
    // channel 1: 20 → 12 (threshold 5, stays above); channel 2: 10 → 5 (threshold 6, crosses)
    const { a, shared, c2, line, reserve, lowEvents } = build([5, 6])
    await reserve([line(a, 3), line(shared, 5)])
    expect(lowEvents()).toEqual([c2])
  })

  it("ignores lines in warehouses the other channel does not sell from", async () => {
    const { a, line, reserve, lowEvents } = build([5, 6])
    await reserve([line(a, 9)])
    expect(lowEvents()).toEqual([])
  })

  it("alerts each crossing channel once", async () => {
    // channel 1: 20 → 12 (threshold 13); channel 2: 10 → 5 (threshold 6)
    const { a, shared, c1, c2, line, reserve, lowEvents } = build([13, 6])
    await reserve([line(a, 3), line(shared, 5)])
    expect(lowEvents()).toEqual([c1, c2])
  })

  it("checks only the writing channel without linked channels", async () => {
    const { a, shared, line, reserve, lowEvents } = build([5, 6])
    await reserve([line(a, 3), line(shared, 5)], false)
    expect(lowEvents()).toEqual([])
  })
})
