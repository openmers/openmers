import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { listShopTexts, loadShopTexts, saveShopTexts, shopTextIn } from "./shopTexts"

const NOW = 1_700_000_000_000
const ACTOR = { type: "admin" as const, id: 1 }

describeOnTargets("short shop texts", (getDb) => {
  it("lists each text once and keeps its translation until the text changes", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    db.prepare(
      `INSERT INTO channels (id, public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
       VALUES (50, 'chn_t', 't', 0, 'TRY', '["TRY"]', 'tr', '["tr","ar"]', ?, ?)`,
    ).run(NOW, NOW)
    db.prepare(
      `INSERT INTO menus (id, public_id, channel_id, handle, title, created_at, updated_at)
       VALUES (50, 'mnu_t', 50, 'main', 'Ana', ?, ?)`,
    ).run(NOW, NOW)
    const link = db.prepare(
      `INSERT INTO menu_items (menu_id, position, label, target_type, target, created_at, updated_at)
       VALUES (50, ?, ?, 'url', '/', ?, ?)`,
    )
    link.run(0, "Ürünler", NOW, NOW)
    link.run(1, "Ürünler", NOW, NOW)
    link.run(2, "Hakkımızda", NOW, NOW)

    const items = [{ text: "Ürünler", translation: "المنتجات" }]
    const list = await saveShopTexts(p, 50, { lang: "ar", items }, NOW, ACTOR)
    expect(list).toEqual([
      { kind: "menu", text: "Ürünler", translations: { ar: "المنتجات" } },
      { kind: "menu", text: "Hakkımızda", translations: {} },
    ])

    const texts = await loadShopTexts(p.db, 50)
    expect(shopTextIn(texts, "ar", "Ürünler")).toBe("المنتجات")
    expect(shopTextIn(texts, "ar", "Hakkımızda")).toBe("Hakkımızda")
    expect(shopTextIn(texts, "tr", "Ürünler")).toBe("Ürünler")

    const none = [{ text: "Ürünler", translation: "" }]
    await saveShopTexts(p, 50, { lang: "ar", items: none }, NOW, ACTOR)
    expect((await listShopTexts(p.db, 50))[0]?.translations).toEqual({})
  })
})
