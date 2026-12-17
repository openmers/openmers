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
})
