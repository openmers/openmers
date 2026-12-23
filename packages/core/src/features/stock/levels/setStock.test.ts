import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { setStock } from "./setStock"

const NOW = 1_700_000_000_000

// Minimal channel + tracked variant + warehouse (same shape as listStockLevels.test.ts).
function seed(db: Database.Database) {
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
  run(
    `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
     VALUES ('var_1', ?, 'SKU-1', ?, ?, ?)`,
    product,
    tax,
    NOW,
    NOW,
  )
  run(
    "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES ('loc_1', 'W', ?, ?)",
    NOW,
    NOW,
  )
  return channel
}

describeOnTargets("setStock", (getDb) => {
  const setup = () => {
    const db = getDb()
    const channel = seed(db)
    const ctx = {
      platform: sqlitePlatform(db),
      channel: { id: channel },
      actor: { type: "admin", id: 1, permissions: new Set(["stock:write"]) },
      now: NOW,
      requestId: "req_set",
      lang: "en",
    } as unknown as Parameters<typeof setStock>[0]
    const level = () =>
      db
        .prepare(
          "SELECT on_hand, safety, version FROM stock_levels WHERE variant_id = (SELECT id FROM product_variants WHERE public_id = 'var_1')",
        )
        .get() as { on_hand: number; safety: number; version: number } | undefined
    const count = (table: string) =>
      db.prepare(`SELECT count(*) FROM ${table}`).pluck().get() as number
    return { db, ctx, level, count }
  }
  const input = (onHand: number, extra: { safety?: number; version?: number } = {}) => ({
    variantPublicId: "var_1",
    locationPublicId: "loc_1",
    onHand,
    thresholds: { low: 2 },
    ...extra,
  })

  it("rejects negative or non-integer quantities before writing", async () => {
    const { ctx, level } = setup()
    for (const bad of [
      input(-1),
      input(1.5),
      input(1, { safety: -1 }),
      input(1, { version: -1 }),
    ]) {
      await expect(setStock(ctx, bad)).rejects.toMatchObject({ code: "INVALID_INPUT" })
    }
    expect(level()).toBeUndefined()
  })

  it("opens the level at zero, sets the quantity and writes movement + audit", async () => {
    const { db, ctx, level } = setup()
    await expect(setStock(ctx, input(7, { safety: 1 }))).resolves.toEqual({ version: null })
    expect(level()).toEqual({ on_hand: 7, safety: 1, version: 1 })
    await setStock(ctx, input(4))
    expect(level()).toEqual({ on_hand: 4, safety: 1, version: 2 })
    expect(db.prepare("SELECT units FROM stock_movements ORDER BY id").pluck().all()).toEqual([
      7, -3,
    ])
    const audit = db
      .prepare("SELECT action, entity_type, request_id FROM audit_log WHERE entity_public_id = ?")
      .all("var_1")
    expect(audit).toHaveLength(2)
    expect(audit[0]).toEqual({
      action: "stock:write",
      entity_type: "stock_level",
      request_id: "req_set",
    })
  })

  it("accepts a zero quantity (zero-delta movement)", async () => {
    const { db, ctx, level } = setup()
    await setStock(ctx, input(0))
    expect(level()).toEqual({ on_hand: 0, safety: 0, version: 1 })
    expect(db.prepare("SELECT units FROM stock_movements").pluck().all()).toEqual([0])
  })

  it("writes with the matching version and refuses a stale one with CONFLICT", async () => {
    const { ctx, level, count } = setup()
    await setStock(ctx, input(5))
    await expect(setStock(ctx, input(6, { version: 1 }))).resolves.toEqual({ version: 2 })
    const movements = count("stock_movements")
    const audits = count("audit_log")
    await expect(setStock(ctx, input(9, { version: 1 }))).rejects.toMatchObject({
      code: "CONFLICT",
    })
    expect(level()).toEqual({ on_hand: 6, safety: 0, version: 2 })
    expect(count("stock_movements")).toBe(movements)
    expect(count("audit_log")).toBe(audits)
  })

  it("refuses a quantity below reserved, allows one at reserved", async () => {
    const { db, ctx, level, count } = setup()
    await setStock(ctx, input(10))
    db.prepare("UPDATE stock_levels SET reserved = 8").run()
    const movements = count("stock_movements")
    await expect(setStock(ctx, input(5))).rejects.toMatchObject({
      code: "CONFLICT",
      message: "on hand cannot go below reserved",
    })
    await expect(setStock(ctx, input(5, { version: 1 }))).rejects.toMatchObject({
      message: "on hand cannot go below reserved",
    })
    expect(level()).toEqual({ on_hand: 10, safety: 0, version: 1 })
    expect(count("stock_movements")).toBe(movements)
    await setStock(ctx, input(8))
    expect(level()).toEqual({ on_hand: 8, safety: 0, version: 2 })
  })

  it("refuses when a reserve lands between the reads and the write", async () => {
    const { db, ctx, level } = setup()
    await setStock(ctx, input(10))
    const atomic = ctx.platform.atomic.bind(ctx.platform)
    const racing = {
      ...ctx,
      platform: {
        ...ctx.platform,
        atomic: (stmts: Parameters<typeof atomic>[0]) => {
          db.prepare("UPDATE stock_levels SET reserved = 8").run()
          return atomic(stmts)
        },
      },
    }
    await expect(setStock(racing, input(5))).rejects.toMatchObject({ code: "CONFLICT" })
    expect(level()).toEqual({ on_hand: 10, safety: 0, version: 1 })
  })

  it("reports an unknown variant as NOT_FOUND", async () => {
    const { ctx } = setup()
    await expect(
      setStock(ctx, { ...input(1), variantPublicId: "var_missing" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  it("keeps damaged and quality control units out of sale next to the safety buffer", async () => {
    const { db, ctx, level } = setup()
    await setStock(ctx, input(10, { safety: 2 }))
    const target = { variantPublicId: "var_1", locationPublicId: "loc_1" }
    await setStock(ctx, { ...target, damaged: 3, quality: 1, reason: "damaged", note: " Wet box " })
    expect(level()).toEqual({ on_hand: 10, safety: 6, version: 2 })
    await setStock(ctx, { ...target, damaged: 1 })
    await setStock(ctx, { ...target, bin: " A-12 " })
    expect(level()).toEqual({ on_hand: 10, safety: 4, version: 4 })
    expect(db.prepare("SELECT damaged, quality, bin FROM stock_levels").get()).toEqual({
      damaged: 1,
      quality: 1,
      bin: "A-12",
    })
    // naming the shelf is not a movement
    expect(
      db
        .prepare("SELECT units, held, reason, note, actor_id FROM stock_movements ORDER BY id")
        .all(),
    ).toEqual([
      { units: 10, held: 2, reason: null, note: null, actor_id: 1 },
      { units: 0, held: 4, reason: "damaged", note: "Wet box", actor_id: 1 },
      { units: 0, held: -2, reason: null, note: null, actor_id: 1 },
    ])
  })

  it("refuses a count when the stock moved since it was read", async () => {
    const { ctx, level } = setup()
    await setStock(ctx, input(5))
    const counted = { variantPublicId: "var_1", locationPublicId: "loc_1", onHand: 4 }
    await expect(setStock(ctx, { ...counted, expectedOnHand: 6 })).rejects.toMatchObject({
      code: "CONFLICT",
      message: "stock changed since it was counted",
    })
    await setStock(ctx, { ...counted, expectedOnHand: 5 })
    expect(level()?.on_hand).toBe(4)
  })
})
