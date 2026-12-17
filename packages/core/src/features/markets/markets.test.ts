import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { loadChannels } from "../channels"
import { createMarket, deleteMarket, listMarkets, updateMarket } from "./crud"

const NOW = 1_700_000_000_000

async function harness(db: Parameters<typeof sqlitePlatform>[0]) {
  db.prepare(
    `INSERT INTO channels
       (public_id, code, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES ('chn_main', 'main', 'USD', '["USD","EUR"]', 'en', '["en","de"]', ?, ?)`,
  ).run(NOW, NOW)
  const platform = sqlitePlatform(db)
  const channel = (await loadChannels(platform))[0]!
  return { platform, ctx: { platform, channel, now: NOW, requestId: "req_markets" } }
}

describeOnTargets("markets CRUD", (getDb) => {
  it("validates currency and language against the channel", async () => {
    const { ctx } = await harness(getDb())
    await expect(
      createMarket(ctx, { name: "UK", currency: "GBP", lang: "en" }),
    ).rejects.toMatchObject({ code: "MARKET_INVALID" })
    await expect(
      createMarket(ctx, { name: "TR", currency: "USD", lang: "tr" }),
    ).rejects.toMatchObject({ code: "MARKET_INVALID" })
  })

  it("creates, lists ordered, updates and deletes; names are unique per channel", async () => {
    const { ctx } = await harness(getDb())
    const eu = await createMarket(ctx, { name: "EU", currency: "EUR", lang: "de", position: 2 })
    expect(eu.id.startsWith("mkt_")).toBe(true)
    await createMarket(ctx, { name: "US", currency: "USD", lang: "en", position: 1 })
    await expect(
      createMarket(ctx, { name: "EU", currency: "USD", lang: "en" }),
    ).rejects.toMatchObject({ code: "MARKET_CONFLICT" })
    expect((await listMarkets(ctx)).map((m) => m.name)).toEqual(["US", "EU"])

    const updated = await updateMarket(ctx, eu.id, { enabled: false })
    expect(updated.enabled).toBe(false)
    await expect(updateMarket(ctx, eu.id, { name: "US" })).rejects.toMatchObject({
      code: "MARKET_CONFLICT",
    })
    await deleteMarket(ctx, eu.id)
    await expect(deleteMarket(ctx, eu.id)).rejects.toMatchObject({ code: "MARKET_NOT_FOUND" })
  })

  it("counts distinct variants priced in each market's currency", async () => {
    const db = getDb()
    const { ctx } = await harness(db)
    db.prepare(
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard','Standard',?,?)",
    ).run(NOW, NOW)
    const taxId = db.prepare("SELECT id FROM tax_categories WHERE code = 'standard'").pluck().get()
    const channelId = db
      .prepare("SELECT id FROM channels WHERE public_id = 'chn_main'")
      .pluck()
      .get()
    db.prepare(
      "INSERT INTO products (id, public_id, status, version, created_at, updated_at) VALUES (1,'prod_1','active',0,?,?)",
    ).run(NOW, NOW)
    for (const [id, sku] of [
      [1, "SKU-1"],
      [2, "SKU-2"],
    ] as const) {
      db.prepare(
        "INSERT INTO product_variants (id, public_id, product_id, sku, tax_category_id, created_at, updated_at) VALUES (?,?,1,?,?,?,?)",
      ).run(id, `vrn_${id}`, sku, taxId, NOW, NOW)
    }
    const list = (id: number, currency: string) =>
      db
        .prepare(
          `INSERT INTO price_lists (id, public_id, name, channel_id, currency, type, priority, includes_tax, created_at, updated_at)
           VALUES (?,?,?,?,?,'base',0,0,?,?)`,
        )
        .run(id, `pl_${id}`, `Base ${currency}`, channelId, currency, NOW, NOW)
    const price = (listId: number, variantId: number, currency: string, minQty = 1) =>
      db
        .prepare(
          "INSERT INTO prices (price_list_id, variant_id, min_qty, amount, currency, created_at, updated_at) VALUES (?,?,?,1000,?,?,?)",
        )
        .run(listId, variantId, minQty, currency, NOW, NOW)
    list(1, "USD")
    list(2, "EUR")

    const eu = await createMarket(ctx, { name: "EU", currency: "EUR", lang: "de" })
    const us = await createMarket(ctx, { name: "US", currency: "USD", lang: "en" })
    const counts = async () =>
      Object.fromEntries((await listMarkets(ctx)).map((m) => [m.name, m.pricedVariantCount]))
    expect(await counts()).toEqual({ EU: 0, US: 0 })

    price(1, 1, "USD")
    price(1, 1, "USD", 5)
    expect(await counts()).toEqual({ EU: 0, US: 1 })

    price(2, 2, "EUR")
    expect(await counts()).toEqual({ EU: 1, US: 1 })
    expect((await updateMarket(ctx, eu.id, { name: "Europe" })).pricedVariantCount).toBe(1)
    expect((await updateMarket(ctx, us.id, { name: "USA" })).pricedVariantCount).toBe(1)
  })
})
