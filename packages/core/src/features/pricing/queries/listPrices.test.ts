import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import type { CatalogCtx } from "../../catalog"
import { createProduct } from "../../catalog/products/createProduct"
import { createDefaultChannel, loadChannels } from "../../channels"
import { createPriceList } from "../priceLists/createPriceList"
import { followPriceList } from "../priceLists/followList"
import { clearPrices } from "../prices/clearPrices"
import { importPrices } from "../prices/importPrices"
import { setPrices } from "../prices/setPrices"
import { getPrices } from "./getPrices"
import { listPrices } from "./listPrices"

const NOW = Date.UTC(2026, 11, 25, 12)

describeOnTargets("a price list as a table", (getDb) => {
  async function setup() {
    const db = getDb()
    const platform = sqlitePlatform(db)
    await createDefaultChannel(platform, { publicId: "chn_1", code: "main", domain: "a.test" }, NOW)
    db.prepare(
      "INSERT INTO tax_categories (id, code, name, created_at, updated_at) VALUES (1,'standard','Standard',?,?)",
    ).run(NOW, NOW)
    const context = async () => {
      const channel = (await loadChannels(platform))[0]
      if (!channel) throw new Error("no channel")
      const actor = { type: "admin" as const, id: 1, permissions: new Set(["prices:write"]) }
      return { platform, channel, actor, now: NOW, requestId: "req", lang: "en" } as CatalogCtx
    }
    const first = await context()
    for (const name of ["Mug", "Pot", "Bag"]) {
      const sku = name.toUpperCase()
      await createProduct(first, {
        status: "active",
        translations: [{ lang: "en", name, slug: name.toLowerCase() }],
        variants: [{ sku, taxCategoryCode: "standard" }],
      })
    }
    const make = async (name: string, currency: string) =>
      (await createPriceList(first, { name, currency, type: "base", includesTax: true })).publicId
    const main = await make("Main", "USD")
    const canada = await make("Canada", "CAD")
    const ctx = await context()
    const table = async (priceListPublicId: string, more = {}) =>
      (await listPrices(ctx, { priceListPublicId, ...more })).items
    const ids = new Map((await table(main)).map((row) => [row.sku, row.variantPublicId]))
    const id = (sku: string) => ids.get(sku) ?? ""
    await setPrices(ctx, {
      priceListPublicId: main,
      items: [
        { variantPublicId: id("MUG"), amount: 1000, compareAtAmount: 2000 },
        { variantPublicId: id("POT"), amount: 5000 },
      ],
    })
    const follow = (compareAt?: boolean) =>
      followPriceList(ctx, {
        publicId: canada,
        follow: { sourcePublicId: main, rate: 1.4, percent: -5, ending: null, compareAt },
      })
    const short = async (more = {}) =>
      (await table(canada, more)).map((row) => [
        row.sku,
        row.origin,
        row.amount,
        row.compareAtAmount,
        row.mainAmount,
      ])
    return { ctx, canada, id, follow, short, table }
  }

  it("shows every variant with where its price comes from", async () => {
    const { ctx, canada, id, follow, short, table } = await setup()
    await follow()
    await setPrices(ctx, {
      priceListPublicId: canada,
      items: [{ variantPublicId: id("POT"), amount: 14900 }],
    })
    expect(await short()).toEqual([
      ["MUG", "rule", 1330, 2660, 1000],
      ["POT", "fixed", 14900, null, 5000],
      ["BAG", "none", null, null, null],
    ])
    expect(await short({ show: "none" })).toHaveLength(1)
    expect((await table(canada, { show: "fixed" })).map((row) => row.productName)).toEqual(["Pot"])
    expect((await table(canada, { q: "mu" })).map((row) => row.sku)).toEqual(["MUG"])

    const page = await listPrices(ctx, { priceListPublicId: canada, limit: 2 })
    expect(page.items).toHaveLength(2)
    const next = await listPrices(ctx, {
      priceListPublicId: canada,
      limit: 2,
      cursor: page.nextCursor ?? "",
    })
    expect(next.items.map((row) => row.sku)).toEqual(["BAG"])
    expect(next.nextCursor).toBeNull()
  })

  it("leaves the price before the discount out when the rule says so", async () => {
    const { follow, short } = await setup()
    await follow(false)
    expect((await short())[0]).toEqual(["MUG", "rule", 1330, null, 1000])
  })

  it("prices a cleared variant by the rule again", async () => {
    const { ctx, canada, id, follow, short } = await setup()
    await follow()
    const priceListPublicId = canada
    await setPrices(ctx, {
      priceListPublicId,
      items: [
        { variantPublicId: id("POT"), amount: 14900 },
        { variantPublicId: id("BAG"), amount: 700 },
      ],
    })
    const variantPublicIds = [id("POT"), id("BAG")]
    const mayWrite = async (variant: string) => variant !== id("BAG")
    expect(await clearPrices(ctx, { priceListPublicId, variantPublicIds, mayWrite })).toEqual({
      cleared: 1,
    })
    expect((await short()).slice(1)).toEqual([
      ["POT", "rule", 6650, null, 5000],
      ["BAG", "fixed", 700, null, null],
    ])
    await clearPrices(ctx, { priceListPublicId, variantPublicIds })
    expect((await short())[2]).toEqual(["BAG", "none", null, null, null])
  })

  it("clears one quantity price and keeps the others", async () => {
    const { ctx, canada, id } = await setup()
    const priceListPublicId = canada
    const variantPublicId = id("BAG")
    await setPrices(ctx, {
      priceListPublicId,
      items: [1, 10, 50].map((minQty) => ({ variantPublicId, minQty, amount: 700 - minQty })),
    })
    await clearPrices(ctx, { priceListPublicId, variantPublicIds: [variantPublicId], minQty: 10 })
    const rows = await getPrices(ctx, {
      variantPublicIds: [variantPublicId],
      priceListPublicIds: [priceListPublicId],
    })
    expect(rows.map((row) => row.minQty).sort((a, b) => a - b)).toEqual([1, 50])
  })

  it("imports only the prices that differ, so the others keep following the rule", async () => {
    const { ctx, canada, follow, short } = await setup()
    await follow()
    const csv = "sku;price;compare_at\nMUG;13,30;26,60\nPOT;149;\nBAG;;\nNOPE;1;\nBAG;x;"
    expect(await importPrices(ctx, { priceListPublicId: canada, csv })).toEqual({
      total: 5,
      applied: 1,
      unchanged: 1,
      errors: [
        { line: 5, message: 'sku "NOPE" not found' },
        { line: 6, message: "prices must be amounts in CAD such as 1234.50" },
      ],
    })
    expect((await short()).map((row) => row.slice(0, 3))).toEqual([
      ["MUG", "rule", 1330],
      ["POT", "fixed", 14900],
      ["BAG", "none", null],
    ])
    await expect(
      importPrices(ctx, { priceListPublicId: canada, csv: "name,price\nMug,1" }),
    ).rejects.toThrow("the columns sku and price")
  })
})
