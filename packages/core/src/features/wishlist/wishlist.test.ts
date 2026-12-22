import { describeOnTargets, seedProducts } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { sql } from "drizzle-orm"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { createDefaultChannel } from "../channels"
import { insertCustomer, NOW } from "../customers/merge/__testing__/seed"
import { addToWishlist, listWishlist, removeFromWishlist, WISHLIST_LIMIT } from "./items"
import { wishlistMergeStatements } from "./merge"
import { getWishlistSettings, setWishlistEnabled } from "./settings"

const admin = { type: "admin" as const, id: 1 }

async function setup(db: Database.Database) {
  const conn = db
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_main", code: "main", domain: "shop.test" },
    NOW,
  )
  const channelId = conn
    .prepare("SELECT id FROM channels WHERE code = 'main'")
    .pluck()
    .get() as number
  seedProducts(conn, { channelId, count: 205 })
  const products = conn
    .prepare("SELECT id, public_id AS publicId FROM products ORDER BY id")
    .all() as { id: number; publicId: string }[]
  const variant = conn
    .prepare(
      "SELECT id, public_id AS publicId, product_id AS productId FROM product_variants ORDER BY id",
    )
    .all() as { id: number; publicId: string; productId: number }[]
  const owner = { customerId: insertCustomer(conn, { channelIds: [channelId] }).id, channelId }
  return { conn, platform, channelId, products, variant, owner }
}

describeOnTargets("wishlist core", (getDb) => {
  it("is disabled by default; enabling is audited and reads back", async () => {
    const s = await setup(getDb())
    expect(await getWishlistSettings(s.platform.db)).toEqual({ enabled: false })
    const productId = s.products[0]?.publicId as string
    for (const call of [
      () => listWishlist(s.platform, { ...s.owner, lang: "en" }),
      () => addToWishlist(s.platform, s.owner, { productId }, NOW),
      () => removeFromWishlist(s.platform, s.owner, { productId }),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: "APP_DISABLED", status: 404 })
    }
    expect(await setWishlistEnabled(s.platform, true, NOW, admin)).toEqual({ enabled: true })
    expect(await getWishlistSettings(s.platform.db)).toEqual({ enabled: true })
    const row = s.conn
      .prepare(
        "SELECT action, entity_public_id AS entity FROM audit_log WHERE action = 'settings:write'",
      )
      .get()
    expect(row).toEqual({ action: "settings:write", entity: "built_in_app:0:wishlist.enabled" })
  })

  it("adds, lists newest first, is idempotent and removes only matching refs", async () => {
    const s = await setup(getDb())
    await setWishlistEnabled(s.platform, true, NOW, admin)
    const [a, b] = s.products as [
      { id: number; publicId: string },
      { id: number; publicId: string },
    ]
    const v = s.variant.find((row) => row.productId === a.id) as { publicId: string }

    await addToWishlist(s.platform, s.owner, { productId: a.publicId }, NOW)
    await addToWishlist(s.platform, s.owner, { productId: a.publicId }, NOW + 1)
    await addToWishlist(s.platform, s.owner, { productId: b.publicId }, NOW + 2)
    await addToWishlist(
      s.platform,
      s.owner,
      { productId: a.publicId, variantId: v.publicId },
      NOW + 3,
    )
    s.conn
      .prepare(
        "INSERT INTO product_view (channel_id, lang, slug, product_id, data) VALUES (?, 'en', 'my-lamp', ?, '{}')",
      )
      .run(s.owner.channelId, b.id)
    const [, onSale] = await listWishlist(s.platform, { ...s.owner, lang: "en" })
    expect(onSale).toMatchObject({ slug: "my-lamp", name: expect.any(String) })
    expect(await listWishlist(s.platform, { ...s.owner, lang: "en" })).toMatchObject([
      { productId: a.publicId, variantId: v.publicId, createdAt: NOW + 3 },
      { productId: b.publicId, variantId: null, createdAt: NOW + 2 },
      { productId: a.publicId, variantId: null, createdAt: NOW },
    ])
    expect(
      (
        await listWishlist(s.platform, {
          ...s.owner,
          lang: "en",
          customerId: s.owner.customerId + 999,
        })
      ).length,
    ).toBe(0)
    await expect(
      addToWishlist(s.platform, s.owner, { productId: "prod_missing" }, NOW),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(
      addToWishlist(s.platform, s.owner, { productId: a.publicId, variantId: "var_missing" }, NOW),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(
      addToWishlist(
        s.platform,
        { ...s.owner, channelId: s.channelId + 999 },
        { productId: a.publicId },
        NOW,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" })

    expect(await removeFromWishlist(s.platform, s.owner, { productId: a.publicId })).toEqual({
      removed: true,
    })
    expect(await removeFromWishlist(s.platform, s.owner, { productId: a.publicId })).toEqual({
      removed: false,
    })
    expect(await listWishlist(s.platform, { ...s.owner, lang: "en" })).toHaveLength(2)
  })

  it("caps the list at 200; re-adding an existing row is still a no-op", async () => {
    const s = await setup(getDb())
    await setWishlistEnabled(s.platform, true, NOW, admin)
    const first = s.products[0]?.publicId as string
    await addToWishlist(s.platform, s.owner, { productId: first }, NOW)
    s.conn.pragma("foreign_keys = OFF")
    const add = s.conn.prepare(
      "INSERT INTO bia_wishlist_items (channel_id, customer_id, product_id, created_at) VALUES (?, ?, ?, ?)",
    )
    for (let i = 0; i < WISHLIST_LIMIT - 1; i++) {
      add.run(s.channelId, s.owner.customerId, 900_000 + i, NOW + i + 1)
    }
    s.conn.pragma("foreign_keys = ON")

    await addToWishlist(s.platform, s.owner, { productId: first }, NOW + 500)
    await expect(
      addToWishlist(
        s.platform,
        s.owner,
        { productId: s.products[1]?.publicId as string },
        NOW + 501,
      ),
    ).rejects.toMatchObject({ code: "LIMIT_EXCEEDED", status: 409 })
    expect(
      s.conn
        .prepare("SELECT count(*) FROM bia_wishlist_items WHERE customer_id = ?")
        .pluck()
        .get(s.owner.customerId),
    ).toBe(WISHLIST_LIMIT)
  })

  it("merge moves only source rows that fit under the 200 cap, oldest first", async () => {
    const s = await setup(getDb())
    const keep = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const merge = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const ids = s.products.map((p) => p.id)
    const add = s.conn.prepare(
      "INSERT INTO bia_wishlist_items (channel_id, customer_id, product_id, variant_id, created_at) VALUES (?, ?, ?, NULL, ?)",
    )
    for (let i = 0; i < 199; i++) add.run(s.channelId, keep.id, ids[i], NOW + i)
    add.run(s.channelId, merge.id, ids[0], NOW + 100)
    add.run(s.channelId, merge.id, ids[199], NOW + 101)
    add.run(s.channelId, merge.id, ids[200], NOW + 102)

    await s.platform.atomic(
      wishlistMergeStatements(s.platform.db, { keepId: keep.id, mergeId: merge.id }, sql`1 = 1`),
    )
    const kept = s.conn
      .prepare(
        "SELECT product_id FROM bia_wishlist_items WHERE customer_id = ? ORDER BY product_id",
      )
      .pluck()
      .all(keep.id) as number[]
    expect(kept).toHaveLength(200)
    expect(kept).toContain(ids[199])
    expect(kept).not.toContain(ids[200])
    expect(
      s.conn
        .prepare("SELECT count(*) FROM bia_wishlist_items WHERE customer_id = ?")
        .pluck()
        .get(merge.id),
    ).toBe(0)
  })
})
