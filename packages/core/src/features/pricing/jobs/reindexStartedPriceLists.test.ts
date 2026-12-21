import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { type CatalogCtx, createProduct, getProduct } from "../../catalog"
import { createDefaultChannel, loadChannels } from "../../channels"
import { createPriceList } from "../priceLists/createPriceList"
import { setPrices } from "../prices/setPrices"
import { maintainPriceLists, reindexStartedPriceLists } from "./reindexStartedPriceLists"

const NOW = Date.UTC(2026, 11, 6, 12)

describeOnTargets("reindexStartedPriceLists", (getDb) => {
  it("queues one reindex when a default list's start passes, and none on the next run", async () => {
    const p = sqlitePlatform(getDb())
    await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
    const channel = (await loadChannels(p))[0]
    if (!channel) throw new Error("no default channel")
    getDb()
      .prepare(
        "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
      )
      .run("standard", "standard", NOW, NOW)
    const ctx: CatalogCtx = {
      platform: p,
      channel,
      actor: { type: "admin", id: 1, permissions: new Set(["prices:write"]) },
      now: NOW,
      requestId: "req_started_lists",
      lang: "en",
    }
    const product = await createProduct(ctx, {
      translations: [{ lang: "en", name: "Pen", slug: "pen" }],
      variants: [{ sku: "P-1", taxCategoryCode: "standard" }],
    })
    const variant = (await getProduct(ctx, product.publicId))?.variants[0]?.publicId ?? ""
    const list = await createPriceList(ctx, {
      name: "Base",
      currency: "USD",
      type: "base",
      includesTax: true,
      startsAt: NOW + 500,
    })
    await setPrices(ctx, {
      priceListPublicId: list.publicId,
      items: [{ variantPublicId: variant, amount: 1000 }],
    })
    getDb()
      .prepare(
        "UPDATE channels SET default_price_list_id = (SELECT id FROM price_lists WHERE public_id = ?)",
      )
      .run(list.publicId)
    const reindexRows = () =>
      getDb().prepare("SELECT dedupe_key FROM outbox WHERE kind = 'reindex'").pluck().all()
    getDb().prepare("DELETE FROM outbox").run()

    // Not started yet: nothing queued.
    expect(await reindexStartedPriceLists({ platform: p, now: NOW + 100 }, NOW)).toBe(0)
    expect(reindexRows()).toEqual([])

    expect(await reindexStartedPriceLists({ platform: p, now: NOW + 1000 }, NOW + 100)).toBe(1)
    expect(reindexRows()).toEqual([`product:${product.publicId}`])

    getDb().prepare("DELETE FROM outbox").run()
    // The next run's window starts at the previous run's clock, so the start is not seen again.
    expect(await maintainPriceLists({ platform: p, now: NOW + 2000 }, NOW + 1000)).toBe(0)
    expect(reindexRows()).toEqual([])
  })
})
