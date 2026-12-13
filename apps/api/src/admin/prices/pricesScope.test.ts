import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import {
  cookieOf,
  type H,
  HOST,
  harness,
  NOW,
  pair,
  setupAndLogin,
} from "../products/__testing__/harness"

const item = (suffix: string, sku: string) => ({
  translations: [{ lang: "en", name: `Product ${suffix}`, slug: `product-${suffix}` }],
  variants: [{ sku, taxCategoryCode: "standard" }],
})

const variantOf = (h: H, productPublicId: string) =>
  (
    h.sqlite.write
      .prepare(
        `SELECT v.public_id AS id FROM product_variants v
         JOIN products p ON p.id = v.product_id WHERE p.public_id = ?`,
      )
      .get(productPublicId) as { id: string }
  ).id

const amount = (h: H, listPublicId: string, variantPublicId: string) =>
  h.sqlite.write
    .prepare(
      `SELECT pr.amount FROM prices pr
       JOIN price_lists pl ON pl.id = pr.price_list_id
       JOIN product_variants pv ON pv.id = pr.variant_id
       WHERE pl.public_id = ? AND pv.public_id = ?`,
    )
    .pluck()
    .get(listPublicId, variantPublicId)

/**
 * Main holds the source list; `secondary` holds the sync target and is also the policy channel, so
 * only `visible` is inside the admin's policy while both variants are sold on `secondary`.
 */
async function scoped() {
  const h = await harness()
  h.setup()
  const cookie = await setupAndLogin(h)
  const owner = rpcTestClient(h.app, HOST, cookie).admin
  const create = async (suffix: string, sku: string) => {
    const res = await owner.products.create.$post({ json: item(suffix, sku) })
    expect(res.status).toBe(200)
    return ((await res.json()) as { publicId: string }).publicId
  }
  const visible = await create("visible", "VIS-1")
  const hidden = await create("hidden", "HID-1")
  const conn = h.sqlite.write
  const main = conn
    .prepare("SELECT id FROM channels WHERE public_id = 'chn_main'")
    .pluck()
    .get() as number
  const secondary = Number(
    conn
      .prepare(
        `INSERT INTO channels
           (public_id, code, default_currency, currencies, default_lang, langs, created_at, updated_at)
         VALUES ('chn_secondary01', 'secondary', 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
      )
      .run(NOW, NOW).lastInsertRowid,
  )
  const list = conn.prepare(
    `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
      created_at, updated_at) VALUES (?, ?, ?, 'USD', 'base', 0, 1, ?, ?)`,
  )
  for (const [publicId, id] of [
    ["pl_main", main],
    ["pl_secondary", secondary],
  ] as const) {
    const listId = list.run(publicId, publicId, id, NOW, NOW).lastInsertRowid
    conn.prepare("UPDATE channels SET default_price_list_id = ? WHERE id = ?").run(listId, id)
  }
  conn.prepare("UPDATE channels SET sync_prices = 1 WHERE id = ?").run(main)
  // The visible product is inside the policy channel; both variants are sold there (sync targets).
  conn
    .prepare(
      `INSERT INTO product_channels (product_id, channel_id, created_at)
       VALUES ((SELECT id FROM products WHERE public_id = ?), ?, ?)`,
    )
    .run(visible, secondary, NOW)
  const assign = conn.prepare(
    `INSERT INTO variant_channels (variant_id, channel_id, created_at)
     VALUES ((SELECT id FROM product_variants WHERE public_id = ?), ?, ?)`,
  )
  for (const variant of [variantOf(h, visible), variantOf(h, hidden)]) {
    assign.run(variant, secondary, NOW)
  }
  // The channel snapshot is cached; a no-op settings update reloads it with the new list and flag.
  const row = conn
    .prepare("SELECT settings_version AS version, timezone FROM channels WHERE id = ?")
    .get(main) as { version: number; timezone: string }
  const reload = await h.call(
    "channels/update",
    {
      id: "chn_main",
      version: row.version,
      defaultCurrency: "USD",
      currencies: ["USD"],
      defaultLang: "en",
      langs: ["en"],
      timezone: row.timezone,
    },
    cookie,
  )
  expect(reload.status).toBe(200)

  const admin = await createAdminUser(conn, {
    email: "pricer@example.com",
    password: "pricer-pass-123",
    role: { code: "scoped_pricer", permissions: ["prices:read", "prices:write"] },
    now: NOW,
  })
  conn
    .prepare(
      `INSERT INTO access_policies
         (public_id, name, role_id, admin_id, resource, condition, active, created_at, updated_at)
       VALUES ('pol_prices_scope', 'test', NULL, ?, 'products', ?, 1, ?, ?)`,
    )
    .run(admin.id, JSON.stringify({ channel: secondary }), NOW, NOW)
  const login = await h.call("auth/login", {
    email: "pricer@example.com",
    password: "pricer-pass-123",
  })
  return {
    h,
    prices: rpcTestClient(h.app, HOST, pair(cookieOf(login))).admin.prices,
    ownerPrices: owner.prices,
    visibleVariant: variantOf(h, visible),
    hiddenVariant: variantOf(h, hidden),
  }
}

describe("admin price writes under a products record policy", () => {
  it("skips an out-of-policy entry with NOT_FOUND and does not sync it", async () => {
    const { h, prices, visibleVariant, hiddenVariant } = await scoped()
    const write = (input: { variantPublicId: string; amount: number }[]) =>
      prices.set.$post({ json: { priceListPublicId: "pl_main", items: input } })

    const res = await write([
      { variantPublicId: visibleVariant, amount: 900 },
      { variantPublicId: hiddenVariant, amount: 700 },
    ])
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([
      expect.objectContaining({ ok: true, index: 0 }),
      expect.objectContaining({ ok: false, index: 1, code: "NOT_FOUND" }),
    ])
    expect(amount(h, "pl_main", visibleVariant)).toBe(900)
    expect(amount(h, "pl_main", hiddenVariant)).toBeUndefined()
    // The hidden variant is sold on the sync target too, but a denied entry is never copied.
    expect(amount(h, "pl_secondary", visibleVariant)).toBe(900)
    expect(amount(h, "pl_secondary", hiddenVariant)).toBeUndefined()
  })

  it("writes the same entry when there is no policy", async () => {
    const { h, ownerPrices, hiddenVariant } = await scoped()
    const res = await ownerPrices.set.$post({
      json: {
        priceListPublicId: "pl_main",
        items: [{ variantPublicId: hiddenVariant, amount: 700 }],
      },
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([expect.objectContaining({ ok: true, index: 0 })])
    expect(amount(h, "pl_main", hiddenVariant)).toBe(700)
  })
})
