import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, OWNER, pair } from "../products/__testing__/harness"

type Setup = Awaited<ReturnType<typeof twoChannels>>

/** Both channels get an EUR default list, wholesale opts into sync and the variant is sold in both. */
async function seedSync(t: Setup) {
  const conn = t.h.sqlite.write
  const main = channelId(t.h, "chn_main")
  const wholesale = channelId(t.h, "chn_wholesale")
  const list = conn.prepare(
    `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority, includes_tax,
      created_at, updated_at) VALUES (?, ?, ?, 'EUR', 'base', 0, 1, ?, ?)`,
  )
  for (const [publicId, id] of [
    ["pl_main", main],
    ["pl_whs", wholesale],
  ] as const) {
    const listId = list.run(publicId, publicId, id, NOW, NOW).lastInsertRowid
    conn.prepare("UPDATE channels SET default_price_list_id = ? WHERE id = ?").run(listId, id)
  }
  conn.prepare("UPDATE channels SET sync_prices = 1 WHERE id = ?").run(wholesale)
  const taxId = conn.prepare("SELECT id FROM tax_categories LIMIT 1").pluck().get()
  const productId = conn
    .prepare(
      "INSERT INTO products (public_id, status, version, created_at, updated_at) VALUES ('prod_s', 'active', 0, ?, ?)",
    )
    .run(NOW, NOW).lastInsertRowid
  const variantId = conn
    .prepare(
      `INSERT INTO product_variants (public_id, product_id, sku, tax_category_id, created_at, updated_at)
       VALUES ('var_s', ?, 'S-1', ?, ?, ?)`,
    )
    .run(productId, taxId, NOW, NOW).lastInsertRowid
  for (const id of [main, wholesale]) {
    conn
      .prepare("INSERT INTO variant_channels (variant_id, channel_id, created_at) VALUES (?, ?, ?)")
      .run(variantId, id, NOW)
  }
  // The channel snapshot is cached; a no-op settings update reloads it with the new defaults.
  const row = conn
    .prepare("SELECT settings_version AS version, timezone FROM channels WHERE id = ?")
    .get(wholesale) as { version: number; timezone: string }
  const reload = await t.asOwner("channels/update", {
    id: "chn_wholesale",
    version: row.version,
    defaultCurrency: "EUR",
    currencies: ["EUR"],
    defaultLang: "en",
    langs: ["en"],
    timezone: row.timezone,
  })
  expect(reload.status).toBe(200)
}

const amount = (t: Setup, list: string) =>
  t.h.sqlite.write
    .prepare(
      "SELECT pr.amount FROM prices pr JOIN price_lists pl ON pl.id = pr.price_list_id WHERE pl.public_id = ?",
    )
    .pluck()
    .get(list)

const write = { priceListPublicId: "pl_whs", items: [{ variantPublicId: "var_s", amount: 900 }] }

describe("price sync respects the admin's channel scope", () => {
  it("a wholesale-only admin's write does not sync into the main channel", async () => {
    const t = await twoChannels()
    await seedSync(t)
    const email = "pricer@example.com"
    const password = "pricer-password-1"
    await createAdminUser(t.h.sqlite.write, {
      name: "pricer",
      email,
      password,
      role: {
        code: "pricer",
        permissions: ["prices:read", "prices:write"],
        channelId: channelId(t.h, "chn_wholesale"),
      },
      now: NOW,
    })
    const cookie = pair(cookieOf(await t.h.call("auth/login", { email, password })))
    const res = await t.send("prices/set", write, { cookie, "x-openmers-channel": "wholesale" })
    expect(res.status).toBe(200)
    expect(amount(t, "pl_whs")).toBe(900)
    expect(amount(t, "pl_main")).toBeUndefined()
  })

  it("an admin with prices:write in both channels still syncs", async () => {
    const t = await twoChannels()
    await seedSync(t)
    const login = await t.h.call("auth/login", { email: OWNER.email, password: OWNER.password })
    const res = await t.send("prices/set", write, {
      cookie: pair(cookieOf(login)),
      "x-openmers-channel": "wholesale",
    })
    expect(res.status).toBe(200)
    expect(amount(t, "pl_main")).toBe(900)
  })
})
