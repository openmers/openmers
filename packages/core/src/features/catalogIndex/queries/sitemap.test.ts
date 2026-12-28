import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import type { CatalogIndexCtx } from "./shared"
import { sitemap } from "./sitemap"

const NOW = 1_700_000_000_000

function seed(db: Database.Database, channelId: number) {
  const run = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  // products + catalog_index rows for product sitemap; "borrowed" is listed without a translation
  for (const [name, robots] of [
    ["all", null],
    ["hidden", "noindex"],
    ["none", "none"],
    ["ok", "index,follow"],
    ["borrowed", null],
  ] as const) {
    const productId = run(
      "INSERT INTO products (public_id, robots, created_at, updated_at) VALUES (?, ?, ?, ?)",
      `prd_${name}`,
      robots,
      NOW,
      NOW,
    )
    if (name !== "borrowed") {
      run(
        `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
         VALUES (?, 'en', ?, ?, ?, ?)`,
        productId,
        name,
        `p-${name}`,
        NOW,
        NOW,
      )
    }
    run(
      `INSERT INTO catalog_index (channel_id, lang, variant_id, product_id, product_public_id,
         slug, name, sku, price_min, price_max, currency, stock_bucket, sort_name, created_at, group_first)
       VALUES (?, 'en', ?, ?, ?, ?, ?, ?, 100, 100, 'USD', 'in_stock', ?, ?, 1)`,
      channelId,
      productId,
      productId,
      `prd_${name}`,
      `p-${name}`,
      name,
      `SKU-${name}`,
      name,
      NOW,
    )
  }
  // collections
  for (const [name, robots] of [
    ["all", null],
    ["hidden", "noindex"],
    ["none", "none"],
    ["ok", "index,follow"],
    ["empty", null],
  ] as const) {
    const id = run(
      "INSERT INTO collections (public_id, position, robots, created_at, updated_at) VALUES (?, 0, ?, ?, ?)",
      `col_${name}`,
      robots,
      NOW,
      NOW,
    )
    run(
      "INSERT INTO collection_translations (collection_id, lang, name, slug, created_at, updated_at) VALUES (?, 'en', ?, ?, ?, ?)",
      id,
      name,
      `c-${name}`,
      NOW,
      NOW,
    )
    run(
      "INSERT INTO collection_channels (collection_id, channel_id, created_at) VALUES (?, ?, ?)",
      id,
      channelId,
      NOW,
    )
  }
  // every collection but "empty" shows a product
  run(
    `INSERT INTO catalog_index_collections (channel_id, collection_id, variant_id)
     SELECT ?, id, 1 FROM collections WHERE public_id <> 'col_empty'`,
    channelId,
  )
  // pages
  for (const [name, robots] of [
    ["all", null],
    ["hidden", "noindex"],
    ["none", "none"],
    ["ok", "index,follow"],
  ] as const) {
    const id = run(
      "INSERT INTO pages (public_id, status, published_at, robots, created_at, updated_at) VALUES (?, 'published', ?, ?, ?, ?)",
      `page_${name}`,
      NOW,
      robots,
      NOW,
      NOW,
    )
    run(
      "INSERT INTO page_translations (page_id, lang, title, slug, created_at, updated_at) VALUES (?, 'en', ?, ?, ?, ?)",
      id,
      name,
      `g-${name}`,
      NOW,
      NOW,
    )
    run(
      "INSERT INTO page_channels (page_id, channel_id, created_at) VALUES (?, ?, ?)",
      id,
      channelId,
      NOW,
    )
  }
  // posts
  for (const [name, robots] of [
    ["all", null],
    ["hidden", "noindex"],
    ["none", "none"],
    ["ok", "index,follow"],
  ] as const) {
    const id = run(
      "INSERT INTO posts (public_id, status, published_at, robots, created_at, updated_at) VALUES (?, 'published', ?, ?, ?, ?)",
      `post_${name}`,
      NOW,
      robots,
      NOW,
      NOW,
    )
    run(
      "INSERT INTO post_translations (post_id, lang, title, slug, created_at, updated_at) VALUES (?, 'en', ?, ?, ?, ?)",
      id,
      name,
      `b-${name}`,
      NOW,
      NOW,
    )
    run(
      "INSERT INTO post_channels (post_id, channel_id, created_at) VALUES (?, ?, ?)",
      id,
      channelId,
      NOW,
    )
  }
}

describeOnTargets("sitemap robots filtering", (getDb) => {
  it("drops noindex/none rows and empty collections, keeps NULL robots for every type", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
    const channel = (await loadChannels(p))[0]
    if (!channel) throw new Error("no channel")
    seed(db, channel.id)
    const ctx: CatalogIndexCtx = { platform: p, channel, lang: "en" }
    for (const [type, slugs] of [
      ["products", ["p-all", "p-ok"]],
      ["collections", ["c-all", "c-ok"]],
      ["pages", ["g-all", "g-ok"]],
      ["posts", ["b-all", "b-ok"]],
    ] as const) {
      const page = await sitemap(ctx, { type, lang: "en" }, NOW)
      expect(page.items.map((item) => item.slug).sort(), type).toEqual(slugs)
    }
  })
})

describeOnTargets("sitemap product lastmod", (getDb) => {
  it("uses products.updatedAt rather than catalogIndex.createdAt", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
    const channel = (await loadChannels(p))[0]
    if (!channel) throw new Error("no channel")
    seed(db, channel.id)
    const updatedAt = NOW + 5_000
    db.prepare("UPDATE products SET updated_at = ? WHERE public_id = 'prd_all'").run(updatedAt)
    const page = await sitemap(
      { platform: p, channel, lang: "en" },
      { type: "products", lang: "en" },
      NOW,
    )
    expect(page.items.find((item) => item.slug === "p-all")?.lastmod).toBe(updatedAt)
  })
})
