import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import type { CatalogCtx } from "../../catalog"
import { createDefaultChannel, loadChannels } from "../../channels"
import { setPrices } from "../prices/setPrices"
import { listPriceLists } from "../queries/listPriceLists"
import { createPriceList } from "./createPriceList"
import { deletePriceList } from "./deletePriceList"
import { followPriceList } from "./followList"

const NOW = Date.UTC(2026, 11, 24, 12)

describeOnTargets("followPriceList", (getDb) => {
  const setup = async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
    const channel = (await loadChannels(p))[0]
    if (!channel) throw new Error("no channel")
    db.prepare(
      "INSERT INTO tax_categories (id, code, name, created_at, updated_at) VALUES (1,'standard','Standard',?,?)",
    ).run(NOW, NOW)
    db.prepare(
      "INSERT INTO products (id, public_id, status, version, created_at, updated_at) VALUES (1,'prod_1','active',0,?,?)",
    ).run(NOW, NOW)
    for (const id of [1, 2]) {
      db.prepare(
        `INSERT INTO product_variants (id, public_id, product_id, sku, tax_category_id, created_at, updated_at)
         VALUES (?, ?, 1, ?, 1, ?, ?)`,
      ).run(id, `var_${id}`, `SKU-${id}`, NOW, NOW)
    }
    const ctx: CatalogCtx = {
      platform: p,
      channel,
      actor: { type: "admin", id: 1, permissions: new Set(["prices:write"]) },
      now: NOW,
      requestId: "req_follow",
      lang: "en",
    }
    const list = async (name: string, currency: string) =>
      (await createPriceList(ctx, { name, currency, type: "contract", includesTax: true })).publicId
    const set = (
      priceListPublicId: string,
      variantPublicId: string,
      amount: number,
      was?: number,
    ) =>
      setPrices(ctx, {
        priceListPublicId,
        items: [{ variantPublicId, amount, compareAtAmount: was ?? null }],
      })
    const pricesOf = (publicId: string) =>
      db
        .prepare(
          `SELECT v.public_id AS variant, amount, compare_at_amount AS was, p.currency, derived
           FROM prices p JOIN product_variants v ON v.id = p.variant_id
           JOIN price_lists l ON l.id = p.price_list_id WHERE l.public_id = ? ORDER BY v.id`,
        )
        .all(publicId)
    return { ctx, list, set, pricesOf }
  }
  const rule = { rate: 1, percent: 0, ending: null }

  it("fills the list, follows later changes and leaves typed prices alone", async () => {
    const { ctx, list, set, pricesOf } = await setup()
    const source = await list("Source", "USD")
    const target = await list("Members", "USD")
    await set(source, "var_1", 1000, 2000)
    await set(source, "var_2", 5000)
    await set(target, "var_2", 4444)
    const follow = { sourcePublicId: source, ...rule, percent: -10 }
    await followPriceList(ctx, { publicId: target, follow })
    expect(pricesOf(target)).toEqual([
      { variant: "var_1", amount: 900, was: 1800, currency: "USD", derived: 1 },
      { variant: "var_2", amount: 4444, was: null, currency: "USD", derived: 0 },
    ])
    await set(source, "var_1", 3000)
    await set(source, "var_2", 6000)
    expect(pricesOf(target)).toMatchObject([{ amount: 2700, was: null }, { amount: 4444 }])

    await followPriceList(ctx, { publicId: target, follow, overwrite: true })
    expect(pricesOf(target)).toMatchObject([{ amount: 2700 }, { amount: 5400, derived: 1 }])

    await expect(deletePriceList(ctx, { publicId: source })).rejects.toMatchObject({
      code: "CONFLICT",
    })
    await followPriceList(ctx, { publicId: target, follow: null })
    await set(source, "var_1", 9900)
    expect(pricesOf(target)).toMatchObject([{ amount: 2700, derived: 0 }, { amount: 5400 }])
  })

  it("converts between currencies with different decimals and applies the ending", async () => {
    const { ctx, list, set, pricesOf } = await setup()
    const source = await list("Source", "USD")
    await set(source, "var_1", 1000)
    await set(source, "var_2", 0)
    const yen = await list("Japan", "JPY")
    await followPriceList(ctx, {
      publicId: yen,
      follow: { sourcePublicId: source, ...rule, rate: 150.4 },
    })
    expect(pricesOf(yen)).toMatchObject([{ amount: 1504, currency: "JPY" }, { amount: 0 }])
    const euro = await list("Europe", "EUR")
    await followPriceList(ctx, {
      publicId: euro,
      follow: { sourcePublicId: source, rate: 0.9, percent: 20, ending: 99 },
    })
    expect(pricesOf(euro)).toMatchObject([{ amount: 1099, currency: "EUR" }, { amount: 0 }])
  })

  it("refuses chains, itself and a rate within one currency", async () => {
    const { ctx, list } = await setup()
    const [a, b, c] = [await list("A", "USD"), await list("B", "USD"), await list("C", "USD")]
    const link = (publicId: string, sourcePublicId: string, rate = 1) =>
      followPriceList(ctx, { publicId, follow: { sourcePublicId, ...rule, rate } })
    await link(b, a)
    const invalid = { code: "INVALID_INPUT" }
    await expect(link(c, b)).rejects.toMatchObject(invalid)
    await expect(link(a, c)).rejects.toMatchObject(invalid)
    await expect(link(c, c)).rejects.toMatchObject(invalid)
    await expect(link(c, a, 2)).rejects.toMatchObject(invalid)
  })

  it("lists the shop's own prices first, with the rule of the others", async () => {
    const { ctx, list } = await setup()
    const [euro, own] = [await list("Europe", "EUR"), await list("Own", "USD")]
    await followPriceList(ctx, { publicId: euro, follow: { sourcePublicId: own, ...rule } })
    const id = getDb().prepare("SELECT id FROM price_lists WHERE public_id = ?").pluck().get(own)
    const channel = { ...ctx.channel, defaultPriceListId: Number(id) }
    expect(await listPriceLists({ ...ctx, channel })).toMatchObject([
      { publicId: own, isDefault: true, follow: null },
      { publicId: euro, isDefault: false, follow: { sourcePublicId: own, rate: 1 } },
    ])
    await expect(
      followPriceList(
        { ...ctx, channel },
        { publicId: own, follow: { sourcePublicId: euro, ...rule } },
      ),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })
})
