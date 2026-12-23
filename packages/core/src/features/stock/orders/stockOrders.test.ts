import { assertNoFullScan, describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { adjustStock } from "../levels/adjustStock"
import { getStockLevels } from "../levels/getStockLevels"
import { listStockHistory } from "../levels/stockHistory"
import { deleteLocation } from "../locations/deleteLocation"
import {
  cancelStockOrder,
  closeStockOrder,
  createStockOrder,
  createSupplier,
  deleteSupplier,
  getStockOrder,
  listStockOrders,
  listStockOrdersQuery,
  listSuppliers,
  receiveStockOrder,
  sendStockOrder,
  updateStockOrder,
  updateSupplier,
} from "./index"

const NOW = 1_700_000_000_000

function seed(db: Database.Database) {
  const run = (text: string, ...args: unknown[]) =>
    Number(db.prepare(text).run(...args, NOW, NOW).lastInsertRowid)
  const channel = run(
    `INSERT INTO channels (public_id, code, default_currency, currencies, langs, created_at, updated_at)
     VALUES ('chn_1', 'c1', 'USD', '["USD"]', '["en"]', ?, ?)`,
  )
  const tax = run(
    "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('std', 'std', ?, ?)",
  )
  const product = run(
    "INSERT INTO products (public_id, created_at, updated_at) VALUES ('prod_1', ?, ?)",
  )
  for (const n of [1, 2]) {
    run(
      `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      `var_${n}`,
      product,
      `SKU-${n}`,
      tax,
    )
    const location = run(
      "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
      `loc_${n}`,
      `Depot ${n}`,
    )
    run(
      `INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at)
       VALUES (?, ?, 0, ?, ?)`,
      channel,
      location,
    )
  }
  return channel
}

describeOnTargets("stock orders", (getDb) => {
  const setup = async () => {
    const db = getDb()
    const channel = seed(db)
    const ctx = {
      platform: sqlitePlatform(db),
      channel: { id: channel, defaultCurrency: "USD" },
      actor: { type: "admin", id: 1, permissions: new Set(["stock:write"]) },
      now: NOW,
      requestId: "req_1",
      lang: "en",
    } as unknown as Parameters<typeof createStockOrder>[0]
    for (const n of [1, 2]) {
      await adjustStock(ctx, {
        variantPublicId: `var_${n}`,
        locationPublicId: "loc_1",
        delta: 10,
      })
    }
    const at = async (variant: string, location: string) =>
      (await getStockLevels(ctx, variant)).find((level) => level.location === location)
    return { db, ctx, at }
  }
  const transfer = (quantity: number) => ({
    kind: "transfer" as const,
    sourceLocationPublicId: "loc_1",
    locationPublicId: "loc_2",
    items: [
      { variantPublicId: "var_1", quantity },
      { variantPublicId: "var_2", quantity: 4 },
    ],
  })

  it("moves a transfer out when sent and in as it arrives, in parts", async () => {
    const { ctx, at } = await setup()
    const { id } = await createStockOrder(ctx, transfer(6))
    expect((await at("var_1", "loc_1"))?.onHand).toBe(10)
    await sendStockOrder(ctx, { id, version: 0 })
    expect((await at("var_1", "loc_1"))?.onHand).toBe(4)
    expect(await at("var_1", "loc_2")).toBeUndefined()

    const first = [
      { variantPublicId: "var_1", received: 3, rejected: 1 },
      { variantPublicId: "var_2", received: 4 },
    ]
    await expect(receiveStockOrder(ctx, { id, version: 1, items: first })).resolves.toEqual({
      status: "open",
    })
    expect(await at("var_1", "loc_2")).toMatchObject({ onHand: 3, incoming: 2 })
    // the same delivery sent twice changes nothing
    await expect(receiveStockOrder(ctx, { id, version: 1, items: first })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
    await expect(
      receiveStockOrder(ctx, {
        id,
        version: 1,
        items: [{ variantPublicId: "var_1", received: 1 }],
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    await expect(
      receiveStockOrder(ctx, {
        id,
        version: 2,
        items: [{ variantPublicId: "var_1", received: 2 }],
      }),
    ).resolves.toEqual({ status: "closed" })
    expect(await at("var_1", "loc_2")).toMatchObject({ onHand: 5, incoming: 0 })

    const history = await listStockHistory(ctx, { variantPublicId: "var_1" })
    expect(history.items.map((row) => [row.onHand, row.stockOrder?.number])).toEqual([
      [2, "TR-1"],
      [3, "TR-1"],
      [-6, "TR-1"],
      [10, undefined],
    ])
  })

  it("sends all lines or none when one is short", async () => {
    const { db, ctx, at } = await setup()
    const { id } = await createStockOrder(ctx, transfer(11))
    const audits = db.prepare("SELECT count(*) FROM audit_log").pluck()
    const before = audits.get()
    await expect(sendStockOrder(ctx, { id, version: 0 })).rejects.toMatchObject({
      message: "not enough free stock at the source",
    })
    expect((await at("var_2", "loc_1"))?.onHand).toBe(10)
    expect(audits.get()).toBe(before)
    expect((await getStockOrder(ctx, id)).status).toBe("draft")

    await updateStockOrder(ctx, { id, version: 0, items: transfer(9).items, carrier: "Van" })
    await expect(sendStockOrder(ctx, { id, version: 0 })).rejects.toMatchObject({
      code: "CONFLICT",
    })
    await sendStockOrder(ctx, { id, version: 1 })
    expect((await at("var_1", "loc_1"))?.onHand).toBe(1)
    await expect(
      updateStockOrder(ctx, { id, version: 2, items: transfer(1).items }),
    ).rejects.toMatchObject({ code: "CONFLICT" })
  })

  it("returns what did not arrive on cancel and leaves it out on close", async () => {
    const { ctx, at } = await setup()
    const { id } = await createStockOrder(ctx, transfer(6))
    await expect(deleteLocation(ctx, "loc_2")).rejects.toMatchObject({ code: "CONFLICT" })
    await sendStockOrder(ctx, { id, version: 0 })
    await receiveStockOrder(ctx, {
      id,
      version: 1,
      items: [{ variantPublicId: "var_1", received: 2 }],
    })
    await cancelStockOrder(ctx, { id, version: 2 })
    expect((await at("var_1", "loc_1"))?.onHand).toBe(8)
    expect((await at("var_2", "loc_1"))?.onHand).toBe(10)

    const second = await createStockOrder(ctx, transfer(1))
    await sendStockOrder(ctx, { id: second.id, version: 0 })
    await closeStockOrder(ctx, { id: second.id, version: 1 })
    expect((await at("var_1", "loc_1"))?.onHand).toBe(7)
    await expect(cancelStockOrder(ctx, { id: second.id, version: 2 })).rejects.toMatchObject({
      code: "CONFLICT",
    })
  })

  it("orders from a supplier and stocks what arrives", async () => {
    const { db, ctx, at } = await setup()
    const supplier = await createSupplier(ctx, { name: " Acme ", email: "a@example.com" })
    await updateSupplier(ctx, { id: supplier.id, version: 0, name: "Acme Ltd" })
    const { id } = await createStockOrder(ctx, {
      kind: "purchase",
      supplierId: supplier.id,
      locationPublicId: "loc_2",
      reference: "INV-7",
      items: [{ variantPublicId: "var_1", quantity: 5, unitCost: 250 }],
    })
    await sendStockOrder(ctx, { id, version: 0 })
    await receiveStockOrder(ctx, {
      id,
      version: 1,
      items: [{ variantPublicId: "var_1", received: 5 }],
    })
    expect((await at("var_1", "loc_2"))?.onHand).toBe(5)
    await deleteSupplier(ctx, { id: supplier.id, version: 1 })
    expect((await listSuppliers(ctx)).items).toEqual([])
    expect(await getStockOrder(ctx, id)).toMatchObject({
      number: "PO-1",
      status: "closed",
      currency: "USD",
      supplier: { name: "Acme Ltd" },
      items: [{ sku: "SKU-1", received: 5, unitCost: 250 }],
    })
    await createStockOrder(ctx, transfer(1))
    const list = await listStockOrders(ctx, { kind: "purchase" })
    expect(list.items).toMatchObject([{ number: "PO-1", from: "Acme Ltd", units: 5, done: 5 }])
    expect((await listStockOrders(ctx, { kind: "purchase", channelIds: [] })).items).toEqual([])
    assertNoFullScan(
      db,
      listStockOrdersQuery(ctx.platform.db, { kind: "purchase", limit: 5 }).toSQL(),
    )
  })
})
