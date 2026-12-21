import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import { getProductView } from "./getProductView"
import type { CatalogIndexCtx } from "./shared"

const NOW = 1_700_000_000_000

function seed(db: Database.Database, channelId: number, robots: string | null) {
  const run = (sql: string, ...args: unknown[]) =>
    Number(db.prepare(sql).run(...args).lastInsertRowid)
  const productId = run(
    "INSERT INTO products (public_id, robots, created_at, updated_at) VALUES (?, ?, ?, ?)",
    "prd_noindex",
    robots,
    NOW,
    NOW,
  )
  run(
    `INSERT INTO product_view (channel_id, lang, slug, product_id, data)
     VALUES (?, 'en', 'p-noindex', ?, ?)`,
    channelId,
    productId,
    JSON.stringify({
      name: "Hidden product",
      description: '<p onclick="x()">Soft</p><script>alert(1)</script>',
    }),
  )
}

describeOnTargets("getProductView", (getDb) => {
  it("returns the live robots value and sanitises a description written past the services", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
    const channel = (await loadChannels(p))[0]
    if (!channel) throw new Error("no channel")
    seed(db, channel.id, "noindex")
    const ctx: CatalogIndexCtx = { platform: p, channel, lang: "en" }
    expect(await getProductView(ctx, "p-noindex")).toMatchObject({
      name: "Hidden product",
      robots: "noindex",
      description: "<p>Soft</p>",
    })
  })
})
