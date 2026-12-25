import { describeOnTargets } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import type { CatalogCtx } from "../../catalog"
import { createDefaultChannel, loadChannels } from "../../channels"
import { createPriceList } from "../priceLists/createPriceList"
import { followPriceList } from "../priceLists/followList"
import { setPrices } from "../prices/setPrices"
import { listPriceLists } from "../queries/listPriceLists"
import { bulletinDue, parseBulletin } from "../rates/bulletin"
import { dailyRates } from "../rates/dailyRates"
import { updateRates } from "./updateRates"

const row = (code: string, unit: number, selling: string) =>
  `<Currency CrossOrder="0" Kod="${code}" CurrencyCode="${code}">
    <Unit>${unit}</Unit><Isim>X</Isim><ForexBuying>1</ForexBuying><ForexSelling>${selling}</ForexSelling>
  </Currency>`
const xml = (day: string, usd: string) => `<?xml version="1.0" encoding="UTF-8"?>
<Tarih_Date Tarih="${day}" Date="x" Bulten_No="2026/243">
  ${row("USD", 1, usd)}${row("EUR", 1, "55")}${row("JPY", 100, "31.8841")}${row("XDR", 1, "")}
</Tarih_Date>`

/** A time in Türkiye in December 2026; the 24th is a Thursday. */
const at = (day: number, hour: number, minute: number) => Date.UTC(2026, 11, day, hour - 3, minute)

describe("the bulletin", () => {
  it("reads the selling rate of one unit and leaves out currencies without one", () => {
    expect(parseBulletin(xml("24.12.2026", "50"))).toEqual({
      day: "2026-12-24",
      rates: [
        { currency: "USD", rateE9: 50_000_000_000 },
        { currency: "EUR", rateE9: 55_000_000_000 },
        { currency: "JPY", rateE9: 318_841_000 },
      ],
    })
    expect(() => parseBulletin("<html>busy</html>")).toThrow()
  })

  it.each([
    ["nothing stored yet", at(26, 3, 0), null, true],
    ["before 15:35", at(24, 15, 34), "2026-12-23", false],
    ["at 15:35", at(24, 15, 35), "2026-12-23", true],
    ["the bank is late", at(24, 16, 20), "2026-12-23", true],
    ["already there", at(24, 15, 40), "2026-12-24", false],
    ["later only once an hour", at(24, 18, 0), "2026-12-23", false],
    ["later once an hour", at(24, 18, 36), "2026-12-23", true],
    ["a weekend with Friday's rates", at(27, 15, 35), "2026-12-25", false],
    ["Friday was missed", at(26, 9, 36), "2026-12-24", true],
  ])("asks the bank or not: %s", (_, now, latest, due) => {
    expect(bulletinDue(now, latest)).toBe(due)
  })
})

describeOnTargets("updateRates", (getDb) => {
  it("moves the lists that follow the daily rate, and no typed price", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const NOW = at(24, 15, 35)
    await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
    const channel = (await loadChannels(p))[0]
    if (!channel) throw new Error("no channel")
    db.exec(`INSERT INTO tax_categories (id, code, name, created_at, updated_at) VALUES (1,'s','S',1,1);
      INSERT INTO products (id, public_id, status, version, created_at, updated_at) VALUES (1,'prod_1','active',0,1,1);
      INSERT INTO product_variants (id, public_id, product_id, sku, tax_category_id, created_at, updated_at)
        VALUES (1,'var_1',1,'A',1,1,1), (2,'var_2',1,'B',1,1,1);`)
    const ctx: CatalogCtx = {
      platform: p,
      channel,
      actor: { type: "admin", id: 1, permissions: new Set(["prices:write"]) },
      now: NOW,
      requestId: "req_rates",
      lang: "en",
    }
    const list = async (currency: string) =>
      (
        await createPriceList(ctx, {
          name: currency,
          currency,
          type: "contract",
          includesTax: true,
        })
      ).publicId
    const [usd, lira, euro, fixed] = [
      await list("USD"),
      await list("TRY"),
      await list("EUR"),
      await list("TRY"),
    ]
    const price = (priceListPublicId: string, variantPublicId: string, amount: number) =>
      setPrices(ctx, {
        priceListPublicId,
        items: [{ variantPublicId, amount, compareAtAmount: null }],
      })
    await price(usd, "var_1", 1000)
    await price(usd, "var_2", 2000)
    const amounts = (publicId: string) =>
      db
        .prepare(
          `SELECT amount FROM prices p JOIN price_lists l ON l.id = p.price_list_id
           WHERE l.public_id = ? ORDER BY variant_id`,
        )
        .all(publicId)
        .map((r) => (r as { amount: number }).amount)

    const follow = { sourcePublicId: usd, rate: 9, percent: 0, ending: null }
    const daily = (publicId: string) =>
      followPriceList(ctx, { publicId, follow: { ...follow, autoRate: true } })
    await expect(daily(lira)).rejects.toThrow("no daily rate")

    await updateRates(p, NOW, async () => xml("23.12.2026", "50"))
    await daily(lira)
    await daily(euro)
    await followPriceList(ctx, { publicId: fixed, follow })
    await price(lira, "var_2", 777)
    expect([amounts(lira), amounts(euro)]).toEqual([
      [50_000, 777],
      [909, 1818],
    ])

    expect(await updateRates(p, NOW, async () => xml("24.12.2026", "52"))).toBe(2)
    expect((await dailyRates(p))?.day).toBe("2026-12-24")
    expect(amounts(lira)).toEqual([52_000, 777])
    expect(amounts(euro)).toEqual([945, 1891])
    expect(amounts(fixed)).toEqual([9000, 18_000])
    const rules = await listPriceLists(ctx)
    expect(rules.find((l) => l.publicId === lira)?.follow).toMatchObject({
      rate: 52,
      autoRate: true,
    })

    // up to date: the bank is not asked again
    expect(await updateRates(p, NOW, () => Promise.reject(new Error("asked")))).toBe(0)
  })
})
