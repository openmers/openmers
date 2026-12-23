import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { auditReserved } from "../jobs/auditReserved"
import { adjustStock } from "./adjustStock"
import { transferStock } from "./transferStock"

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

describeOnTargets("transferStock", (getDb) => {
  const setup = async () => {
    const db = getDb()
    const channel = seed(db)
    db.prepare(
      "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES ('loc_2', 'X', 1, 1)",
    ).run()
    const link = (location: string) =>
      db
        .prepare(
          `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
           SELECT ?, id, 0, 1, 1 FROM stock_locations WHERE public_id = ?`,
        )
        .run(channel, location)
    link("loc_1")
    const ctx = {
      platform: sqlitePlatform(db),
      channel: { id: channel },
      actor: { type: "admin", id: 1, permissions: new Set(["stock:write"]) },
      now: NOW,
      requestId: "req_move",
      lang: "en",
    } as unknown as Parameters<typeof transferStock>[0]
    await adjustStock(ctx, { variantPublicId: "var_1", locationPublicId: "loc_1", delta: 10 })
    db.prepare("DELETE FROM outbox").run()
    const move = (quantity: number, to = "loc_2", from = "loc_1") =>
      transferStock(ctx, {
        variantPublicId: "var_1",
        fromLocationPublicId: from,
        toLocationPublicId: to,
        quantity,
      })
    const onHand = () =>
      db.prepare("SELECT on_hand FROM stock_levels ORDER BY location_id").pluck().all()
    const events = () => db.prepare("SELECT event FROM outbox ORDER BY id").pluck().all()
    return { db, ctx, link, move, onHand, events }
  }

  it("moves units, keeps the total and records both sides", async () => {
    const t = await setup()
    await t.move(4)
    expect(t.onHand()).toEqual([6, 4])
    expect(
      t.db.prepare("SELECT units FROM stock_movements WHERE kind = 'transfer'").pluck().all(),
    ).toEqual([-4, 4])
    expect(
      t.db.prepare("SELECT count(*) FROM audit_log WHERE action = 'stock:transfer'").pluck().get(),
    ).toBe(1)
    expect((await auditReserved(t.ctx.platform)).drifts).toEqual([])
    await t.move(4, "loc_1", "loc_2")
    expect(t.onHand()).toEqual([10, 0])
  })

  it("leaves reserved units where they are", async () => {
    const t = await setup()
    t.db.prepare("UPDATE stock_levels SET reserved = 7").run()
    await expect(t.move(4)).rejects.toMatchObject({ code: "CONFLICT" })
    expect(t.onHand()).toEqual([10, 0])
    expect(t.events()).toEqual([])
    await t.move(3)
    expect(t.onHand()).toEqual([7, 3])
  })

  it("warns of low stock only when the shop's own total drops", async () => {
    const alone = await setup()
    await alone.move(10)
    expect(alone.events()).toContain("stock.low")
  })

  it("does not warn when the shop sells from both", async () => {
    const both = await setup()
    both.link("loc_2")
    await both.move(10)
    expect(both.events()).not.toContain("stock.low")
  })

  it("refuses the same, an unknown or an empty source and a bad amount", async () => {
    const t = await setup()
    await expect(t.move(1, "loc_1")).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(t.move(0)).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await expect(t.move(1, "loc_x")).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(t.move(1, "loc_1", "loc_2")).rejects.toMatchObject({ code: "CONFLICT" })
    expect(t.onHand()[0]).toBe(10)
  })
})
