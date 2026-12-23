import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { getStockLevels } from "./getStockLevels"

const NOW = 1_700_000_000_000

function seed(db: Database.Database) {
  let n = 0
  const run = (text: string, ...args: unknown[]) =>
    Number(db.prepare(text).run(...args).lastInsertRowid)
  const channel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
     VALUES ('chn_1', 'c1', 'USD', '["USD"]', '["en"]', ?, ?)`,
    NOW,
    NOW,
  )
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
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
     VALUES ('var_1', ?, 'SKU-1', ?, ?, ?)`,
    product,
    tax,
    NOW,
    NOW,
  )
  const location = (publicId: string, linked: boolean) => {
    const id = run(
      "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES (?, 'W', ?, ?)",
      publicId,
      NOW,
      NOW,
    )
    if (linked) {
      run(
        `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
         VALUES (?, ?, 0, ?, ?)`,
        channel,
        id,
        NOW,
        NOW,
      )
    }
    return id
  }
  const level = (locationId: number, onHand: number) =>
    run(
      `INSERT INTO stock_levels (variant_id, location_id, on_hand, reserved, safety, created_at, updated_at)
       VALUES (?, ?, ?, 0, 0, ?, ?)`,
      variant,
      locationId,
      onHand,
      NOW,
      NOW,
    )
  level(location("loc_linked", true), 4)
  level(location("loc_foreign", false), 9)
  n += 2
  return { channel, n }
}

describeOnTargets("getStockLevels", (getDb) => {
  it("returns only the warehouses linked to the request channel", async () => {
    const db = getDb()
    const s = seed(db)
    const ctx = {
      platform: sqlitePlatform(db),
      channel: { id: s.channel },
    } as unknown as Parameters<typeof getStockLevels>[0]
    expect(await getStockLevels(ctx, "var_1")).toEqual([
      {
        location: "loc_linked",
        onHand: 4,
        reserved: 0,
        safety: 0,
        damaged: 0,
        quality: 0,
        bin: null,
        incoming: 0,
        available: 4,
        version: 0,
      },
    ])
  })
})
