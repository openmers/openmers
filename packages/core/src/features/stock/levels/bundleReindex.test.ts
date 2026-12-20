import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { adjustStock } from "./adjustStock"
import { setStock } from "./setStock"

const NOW = 1_700_000_000_000

describeOnTargets("stock writes reindex bundles", (getDb) => {
  it("reindexes a bundle built on the written variant when its own bucket changes", async () => {
    const db = getDb()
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
    run(
      "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES ('loc_1', 'W', ?, ?)",
      NOW,
      NOW,
    )
    const ctx = {
      platform: sqlitePlatform(db),
      channel: { id: channel },
      actor: { type: "admin", id: 1, permissions: new Set(["stock:write"]) },
      now: NOW,
      requestId: "req_b",
      lang: "en",
    } as unknown as Parameters<typeof adjustStock>[0]
    const target = { variantPublicId: "var_1", locationPublicId: "loc_1", thresholds: { low: 2 } }
    const jobs = () => {
      const out = db
        .prepare("SELECT json_extract(payload, '$.product') FROM outbox WHERE kind = 'reindex'")
        .pluck()
        .all()
      db.prepare("DELETE FROM outbox WHERE kind = 'reindex'").run()
      return out
    }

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
})
