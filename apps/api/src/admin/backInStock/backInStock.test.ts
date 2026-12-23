import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

async function setup() {
  const t = await twoChannels()
  t.h.setup()
  const admin = async (email: string, password: string, permissions?: string[]) => {
    await createAdminUser(t.h.sqlite.write, {
      email,
      password,
      ...(permissions ? { role: { code: email.split("@")[0] as string, permissions } } : {}),
      now: NOW,
    })
    const cookie = pair(cookieOf(await t.h.call("auth/login", { email, password })))
    return (path: string, input: unknown) =>
      t.send(path, input, { cookie, "x-openmers-channel": "main" })
  }
  const audit = () =>
    t.h.sqlite.write
      .prepare(
        `SELECT actor_type, actor_id, entity_public_id, channel_id, before, after
         FROM audit_log WHERE action = 'settings:write' ORDER BY seq`,
      )
      .all() as {
      actor_type: string
      actor_id: number | null
      entity_public_id: string
      channel_id: number | null
      before: string | null
      after: string | null
    }[]
  return { ...t, admin, audit }
}

describe("admin backInStock routes", () => {
  it("answers 401 unauthenticated and 403 without permission, writing nothing", async () => {
    const t = await setup()
    for (const [path, input] of [
      ["backInStock/settings/get", {}],
      ["backInStock/settings/update", { enabled: true }],
      ["backInStock/subscriptions/demand", { limit: 10 }],
    ] as const) {
      expect((await t.send(path, input)).status, path).toBe(401)
    }
    const noPerm = await t.admin("noperm@example.com", "noperm-pass-123")
    expect((await noPerm("backInStock/settings/get", {})).status).toBe(403)
    expect((await noPerm("backInStock/settings/update", { enabled: true })).status).toBe(403)
    expect((await noPerm("backInStock/subscriptions/demand", { limit: 10 })).status).toBe(403)
    expect(t.audit()).toEqual([])
    expect((await t.asOwner("backInStock/settings/get", {})).body).toEqual({ enabled: false })
  })

  it("a channel-bound admin cannot flip the store-wide flags", async () => {
    const t = await setup()
    // The wholesale admin holds settings:write on wholesale only.
    expect((await t.asB("backInStock/settings/update", { enabled: true })).status).toBe(403)
    expect((await t.asB("wishlist/settings/update", { enabled: true })).status).toBe(403)
    expect((await t.asOwner("backInStock/settings/get", {})).body).toEqual({ enabled: false })
    expect(t.audit()).toEqual([])
  })

  it("updates the store-wide setting and audits the signed-in admin", async () => {
    const t = await setup()
    const ownerId = t.h.sqlite.write
      .prepare("SELECT id FROM admin_users WHERE email = 'sahip@example.com'")
      .pluck()
      .get()
    const update = await t.asOwner("backInStock/settings/update", { enabled: true })
    expect(update.status).toBe(200)
    expect(update.body).toEqual({ enabled: true })
    expect((await t.asOwner("backInStock/settings/get", {})).body).toEqual({ enabled: true })

    const rows = t.audit()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      actor_type: "admin",
      actor_id: ownerId,
      entity_public_id: "built_in_app:0:backInStock.enabled",
      channel_id: null,
      before: null,
    })
    expect(JSON.parse(rows[0]?.after ?? "")).toEqual({
      scope: "built_in_app",
      scopeId: 0,
      key: "backInStock.enabled",
      value: true,
    })
  })

  it("counts waiting requests per request channel with that channel's product name", async () => {
    const t = await setup()
    expect((await t.asOwner("backInStock/settings/update", { enabled: true })).status).toBe(200)
    const created = await t.asOwner("products/create", {
      translations: [{ lang: "en", name: "Default Name", slug: "default-name" }],
      variants: [{ sku: "BIS-1", taxCategoryCode: "standard" }],
    })
    expect(created.status).toBe(200)
    const productId = created.body.publicId as string
    const mainId = channelId(t.h, "chn_main")
    const wholesaleId = channelId(t.h, "chn_wholesale")
    const variantId = t.h.sqlite.write
      .prepare(
        `SELECT v.public_id FROM product_variants v
         JOIN products p ON p.id = v.product_id WHERE p.public_id = ?`,
      )
      .pluck()
      .get(productId) as string
    t.h.sqlite.write
      .prepare(
        `INSERT INTO product_translations
           (product_id, lang, channel_id, name, slug, created_at, updated_at)
         VALUES ((SELECT id FROM products WHERE public_id = ?), 'en', ?, 'Wholesale Name',
           'wholesale-name', ?, ?)`,
      )
      .run(productId, wholesaleId, NOW, NOW)
    const insert = t.h.sqlite.write.prepare(
      `INSERT INTO bia_back_in_stock_subscriptions
         (channel_id, variant_id, email, locale, created_at, confirmed_at)
       VALUES (?, (SELECT id FROM product_variants WHERE public_id = ?), ?, 'en', ?, 1)`,
    )
    insert.run(mainId, variantId, "a@example.com", NOW)
    insert.run(mainId, variantId, "b@example.com", NOW)
    insert.run(wholesaleId, variantId, "c@example.com", NOW)

    const main = await t.asOwner("backInStock/subscriptions/demand", { limit: 10 })
    expect(main.status).toBe(200)
    expect(main.body).toMatchObject({
      items: [{ variantId, productId, name: "Default Name", waiting: 2 }],
    })
    const wholesale = await t.asB("backInStock/subscriptions/demand", { limit: 10 })
    expect(wholesale.status).toBe(200)
    expect(wholesale.body).toMatchObject({
      items: [{ variantId, productId, name: "Wholesale Name", waiting: 1 }],
    })
  })
})
