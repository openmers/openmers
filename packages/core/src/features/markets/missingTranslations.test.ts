import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { loadChannels } from "../channels"
import { createMarket } from "./crud"
import { missingTranslations } from "./missingTranslations"

const NOW = 1_700_000_000_000

async function harness(db: Parameters<typeof sqlitePlatform>[0]) {
  db.prepare(
    `INSERT INTO channels
       (public_id, code, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES ('chn_main', 'main', 'USD', '["USD"]', 'en', '["en","de"]', ?, ?)`,
  ).run(NOW, NOW)
  const platform = sqlitePlatform(db)
  const channel = (await loadChannels(platform))[0]
  if (!channel) throw new Error("missing channel")
  const ctx = { platform, channel, now: NOW, requestId: "req_missing" }
  const channelId = Number(
    db.prepare("SELECT id FROM channels WHERE public_id = 'chn_main'").pluck().get(),
  )
  return { ctx, channelId }
}

describeOnTargets("markets missing translations", (getDb) => {
  it("counts and lists entities missing a translation for the market language", async () => {
    const db = getDb()
    const { ctx, channelId } = await harness(db)
    const de = await createMarket(ctx, { name: "DE", currency: "USD", lang: "de" })
    const en = await createMarket(ctx, { name: "EN", currency: "USD", lang: "en" })

    const insertProduct = (id: number, publicId: string, deleted = false) =>
      db
        .prepare(
          `INSERT INTO products (id, public_id, status, version, deleted_at, created_at, updated_at)
           VALUES (?,?,'active',0,?,?,?)`,
        )
        .run(id, publicId, deleted ? NOW : null, NOW, NOW)
    insertProduct(1, "prd_one")
    insertProduct(2, "prd_two")
    insertProduct(3, "prd_deleted", true)
    for (const id of [1, 2, 3]) {
      db.prepare(
        "INSERT INTO product_channels (product_id, channel_id, created_at) VALUES (?,?,?)",
      ).run(id, channelId, NOW)
    }
    const productTranslation = (productId: number, lang: string, name: string) =>
      db
        .prepare(
          `INSERT INTO product_translations (product_id, lang, channel_id, name, slug, created_at, updated_at)
           VALUES (?,?,NULL,?,?,?,?)`,
        )
        .run(productId, lang, name, `${name.toLowerCase()}-${lang}`, NOW, NOW)
    productTranslation(1, "en", "Product One")
    productTranslation(2, "de", "Produkt Zwei")

    db.prepare(
      `INSERT INTO collections (id, public_id, position, inherit_filters, version, created_at, updated_at)
       VALUES (1, 'col_one', 0, 1, 0, ?, ?)`,
    ).run(NOW, NOW)
    db.prepare(
      `INSERT INTO collections (id, public_id, position, inherit_filters, version, created_at, updated_at)
       VALUES (2, 'col_two', 0, 1, 0, ?, ?)`,
    ).run(NOW, NOW)
    for (const id of [1, 2]) {
      db.prepare(
        "INSERT INTO collection_channels (collection_id, channel_id, created_at) VALUES (?,?,?)",
      ).run(id, channelId, NOW)
    }
    db.prepare(
      "INSERT INTO collection_translations (collection_id, lang, name, slug, created_at, updated_at) VALUES (2,'de','Kollektion Zwei','zwei',?,?)",
    ).run(NOW, NOW)

    db.prepare(
      `INSERT INTO pages (id, public_id, status, version, created_at, updated_at)
       VALUES (1, 'page_one', 'draft', 0, ?, ?)`,
    ).run(NOW, NOW)
    db.prepare(
      `INSERT INTO pages (id, public_id, status, version, created_at, updated_at)
       VALUES (2, 'page_two', 'draft', 0, ?, ?)`,
    ).run(NOW, NOW)
    for (const id of [1, 2]) {
      db.prepare("INSERT INTO page_channels (page_id, channel_id, created_at) VALUES (?,?,?)").run(
        id,
        channelId,
        NOW,
      )
    }
    db.prepare(
      "INSERT INTO page_translations (page_id, lang, title, slug, body_md, created_at, updated_at) VALUES (2,'de','Seite Zwei','zwei','',?,?)",
    ).run(NOW, NOW)

    const deReport = await missingTranslations(ctx, de.id)
    expect(deReport.lang).toBe("de")
    expect(deReport.products).toEqual({
      count: 1,
      items: [{ publicId: "prd_one", name: "Product One" }],
    })
    expect(deReport.collections).toEqual({
      count: 1,
      items: [{ publicId: "col_one", name: "" }],
    })
    expect(deReport.pages).toEqual({
      count: 1,
      items: [{ publicId: "page_one", name: "" }],
    })

    const enReport = await missingTranslations(ctx, en.id)
    expect(enReport.lang).toBe("en")
    expect(enReport.products).toEqual({
      count: 1,
      items: [{ publicId: "prd_two", name: "Produkt Zwei" }],
    })
    expect(enReport.collections.count).toBe(2)
    expect(enReport.pages.count).toBe(2)

    await expect(missingTranslations(ctx, "mkt_unknown")).rejects.toMatchObject({
      code: "MARKET_NOT_FOUND",
    })
  })
})
