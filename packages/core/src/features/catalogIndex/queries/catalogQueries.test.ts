import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import { facetCounts } from "./facetCounts"
import { listFiltered } from "./listFiltered"
import type { CatalogIndexCtx } from "./shared"

const NOW = 1_700_000_000_000

function indexRow(
  db: Database.Database,
  row: {
    channelId: number
    variantId: number
    productId: number
    name: string
    price: number
    createdAt: number
  },
): number {
  return Number(
    db
      .prepare(
        `INSERT INTO catalog_index (channel_id, lang, variant_id, product_id, product_public_id,
           slug, name, sku, price_min, price_max, currency, stock_bucket, sort_name, created_at, group_first)
         VALUES (?, 'en', ?, ?, ?, ?, ?, ?, ?, ?, 'USD', 'in_stock', ?, ?, 1)`,
      )
      .run(
        row.channelId,
        row.variantId,
        row.productId,
        `prd_${row.variantId}`,
        `p-${row.variantId}`,
        row.name,
        `SKU-${row.variantId}`,
        row.price,
        row.price,
        row.name.toLowerCase(),
        row.createdAt,
      ).lastInsertRowid,
  )
}

/**
 * Two channels: channel 1 has three cards (brand acme/zeta, one color, one collection with manual
 * positions) and channel 2 has its own card, so channel scoping is observable.
 */
async function prepare(getDb: () => Database.Database) {
  const db = getDb()
  const p = sqlitePlatform(db)
  await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
  const channel = (await loadChannels(p))[0]
  if (!channel) throw new Error("no channel")
  db.prepare(
    `INSERT INTO channels (public_id, code, is_default, default_currency, currencies, default_lang,
       langs, created_at, updated_at)
     VALUES ('chn_other', 'other', 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
  ).run(NOW, NOW)
  const channelId = (code: string) =>
    Number(db.prepare("SELECT id FROM channels WHERE code = ?").pluck().get(code))
  const otherChannelId = channelId("other")

  const insert = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  const brand = insert(
    "INSERT INTO facets (code, private, created_at, updated_at) VALUES ('brand', 0, ?, ?)",
    NOW,
    NOW,
  )
  const color = insert(
    "INSERT INTO facets (code, private, created_at, updated_at) VALUES ('color', 0, ?, ?)",
    NOW,
    NOW,
  )
  const fv = (facetId: number, code: string) =>
    insert(
      "INSERT INTO facet_values (facet_id, code, created_at, updated_at) VALUES (?, ?, ?, ?)",
      facetId,
      code,
      NOW,
      NOW,
    )
  const acme = fv(brand, "acme")
  const zeta = fv(brand, "zeta")
  const red = fv(color, "red")
  const collectionId = insert(
    "INSERT INTO collections (public_id, position, created_at, updated_at) VALUES ('col_sale', 0, ?, ?)",
    NOW,
    NOW,
  )

  const specs = [
    { variantId: 10, name: "Lamp", brand: acme, color: red, position: 2 },
    { variantId: 11, name: "Desk", brand: acme, position: 0 },
    { variantId: 12, name: "Chair", brand: zeta, position: 1 },
  ]
  for (const [i, spec] of specs.entries()) {
    const rowid = indexRow(db, {
      channelId: channel.id,
      variantId: spec.variantId,
      productId: i + 1,
      name: spec.name,
      price: 1000 - i * 100,
      createdAt: NOW + i,
    })
    for (const valueId of [spec.brand, spec.color]) {
      if (valueId === undefined) continue
      db.prepare(
        "INSERT INTO catalog_index_facets (channel_id, facet_value_id, variant_id) VALUES (?, ?, ?)",
      ).run(channel.id, valueId, spec.variantId)
    }
    if (spec.position !== undefined) {
      db.prepare(
        "INSERT INTO catalog_index_collections (channel_id, collection_id, variant_id, position) VALUES (?, ?, ?, ?)",
      ).run(channel.id, collectionId, spec.variantId, spec.position)
    }
    db.prepare(
      "INSERT INTO catalog_fts (rowid, name, sku, facet_text, description_excerpt) VALUES (?, ?, ?, '', '')",
    ).run(rowid, spec.name.toLowerCase(), `sku-${spec.variantId}`)
  }

  const otherRowid = indexRow(db, {
    channelId: otherChannelId,
    variantId: 90,
    productId: 90,
    name: "Other",
    price: 500,
    createdAt: NOW,
  })
  db.prepare(
    "INSERT INTO catalog_index_facets (channel_id, facet_value_id, variant_id) VALUES (?, ?, 90)",
  ).run(otherChannelId, acme)
  db.prepare(
    "INSERT INTO catalog_fts (rowid, name, sku, facet_text, description_excerpt) VALUES (?, 'other', 'sku-90', '', '')",
  ).run(otherRowid)

  const ctxFor = (id: number): CatalogIndexCtx => ({
    platform: p,
    channel: { ...channel, id },
    lang: "en",
  })
  return { db, p, channel, otherChannelId, collectionId, ctxFor }
}

const products = (page: { items: { product: string }[] }) => page.items.map((i) => i.product)

describeOnTargets("catalog index queries", (getDb) => {
  it("listFiltered: AND facets, one card per product, unknown filter is empty", async () => {
    const { ctxFor } = await prepare(getDb)
    const ctx = ctxFor(1)
    const all = await listFiltered(ctx)
    expect(products(all)).toEqual(["prd_10", "prd_11", "prd_12"])
    expect(all.nextCursor).toBeNull()

    expect(products(await listFiltered(ctx, { facets: ["brand:acme", "color:red"] }))).toEqual([
      "prd_10",
    ])
    expect(products(await listFiltered(ctx, { facets: ["brand:acme"] }))).toEqual([
      "prd_10",
      "prd_11",
    ])
    expect(await listFiltered(ctx, { facets: ["brand:missing"] })).toEqual({
      items: [],
      nextCursor: null,
    })
  })

  it("listFiltered: collection order, named sort cursors, invalid cursor rejected", async () => {
    const { ctxFor, collectionId } = await prepare(getDb)
    const ctx = ctxFor(1)
    expect(collectionId).toBeGreaterThan(0)
    // Manual position order: 11 (0), 12 (1), 10 (2).
    expect(products(await listFiltered(ctx, { collection: "col_sale" }))).toEqual([
      "prd_11",
      "prd_12",
      "prd_10",
    ])

    const seen: string[] = []
    let cursor: string | undefined
    for (let i = 0; i < 3; i += 1) {
      const chunk = await listFiltered(ctx, { sort: "name", cursor, limit: 1 })
      seen.push(...products(chunk))
      cursor = chunk.nextCursor ?? undefined
    }
    expect(seen).toEqual(["prd_12", "prd_11", "prd_10"])
    expect(cursor).toBeUndefined()
    expect(products(await listFiltered(ctx, { sort: "price" }))).toEqual([
      "prd_12",
      "prd_11",
      "prd_10",
    ])

    await expect(listFiltered(ctx, { cursor: "garbage" })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    })
  })

  it("lists only the requested channel; a channel without rows returns an empty page", async () => {
    const { db, p, channel, otherChannelId, ctxFor } = await prepare(getDb)
    expect(products(await listFiltered(ctxFor(1)))).toEqual(["prd_10", "prd_11", "prd_12"])
    expect(products(await listFiltered(ctxFor(otherChannelId)))).toEqual(["prd_90"])

    const emptyId = Number(
      db
        .prepare(
          `INSERT INTO channels (public_id, code, is_default, default_currency, currencies,
             default_lang, langs, created_at, updated_at)
           VALUES ('chn_empty', 'empty', 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?) RETURNING id`,
        )
        .pluck()
        .get(NOW, NOW),
    )
    const emptyCtx: CatalogIndexCtx = {
      platform: p,
      channel: { ...channel, id: emptyId },
      lang: "en",
    }
    expect(await listFiltered(emptyCtx)).toEqual({ items: [], nextCursor: null })
  })

  it("facetCounts: grouped counts, narrowed by filter, search term and channel", async () => {
    const { ctxFor, otherChannelId } = await prepare(getDb)
    const ctx = ctxFor(1)
    const unnamed = { facetName: null, valueName: null }
    expect(await facetCounts(ctx)).toEqual([
      { facet: "brand", value: "acme", ...unnamed, count: 2 },
      { facet: "brand", value: "zeta", ...unnamed, count: 1 },
      { facet: "color", value: "red", ...unnamed, count: 1 },
    ])
    expect(await facetCounts(ctx, { facets: ["color:red"] })).toEqual([
      { facet: "brand", value: "acme", ...unnamed, count: 1 },
      { facet: "color", value: "red", ...unnamed, count: 1 },
    ])
    expect(await facetCounts(ctx, { facets: ["brand:missing"] })).toEqual([])
    expect(await facetCounts(ctx, { q: "lamp" })).toEqual([
      { facet: "brand", value: "acme", ...unnamed, count: 1 },
      { facet: "color", value: "red", ...unnamed, count: 1 },
    ])
    expect(await facetCounts(ctx, { q: "   " })).toEqual([])
    expect(await facetCounts(ctxFor(otherChannelId))).toEqual([
      { facet: "brand", value: "acme", ...unnamed, count: 1 },
    ])
  })
})
