import { openTestDb } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createProduct } from "../../catalog/products/createProduct"
import type { CatalogCtx } from "../../catalog/products/types"
import { createDefaultChannel, loadChannels } from "../../channels"
import { createPriceList } from "../../pricing/priceLists/createPriceList"
import { setPrices } from "../../pricing/prices/setPrices"
import { searchOrderVariants } from "./searchOrderVariants"

const NOW = 1_700_000_000_000

async function prepare() {
  const conn = openTestDb()
  const p = sqlitePlatform(conn)
  await createDefaultChannel(p, { publicId: "chn_main", code: "main", domain: "shop.test" }, NOW)
  conn
    .prepare(
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard','Standard',?,?)",
    )
    .run(NOW, NOW)
  const channel = (await loadChannels(p))[0]
  if (!channel) throw new Error("missing channel")
  const ctx: CatalogCtx = {
    platform: p,
    channel,
    actor: { type: "admin", id: 1, permissions: new Set(["products:read", "products:write"]) },
    now: NOW,
    requestId: "req_variant_search",
    lang: "en",
  }
  return { conn, ctx, channel }
}

describe("searchOrderVariants", () => {
  it("finds a channel variant without stock by SKU and by product name, with label and price", async () => {
    const { conn, ctx, channel } = await prepare()
    const created = await createProduct(ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Digital Guide", slug: "digital-guide" }],
      options: [
        {
          code: "format",
          name: "Format",
          values: [
            { code: "pdf", name: "PDF" },
            { code: "epub", name: "EPUB" },
          ],
        },
      ],
      variants: [
        {
          sku: "GUIDE-PDF",
          taxCategoryCode: "standard",
          optionValues: [{ option: "format", value: "pdf" }],
        },
        {
          sku: "GUIDE-EPUB",
          taxCategoryCode: "standard",
          optionValues: [{ option: "format", value: "epub" }],
        },
      ],
    })
    const list = await createPriceList(ctx, {
      name: "Base",
      currency: "USD",
      type: "base",
      includesTax: false,
    })
    const variant = conn
      .prepare("SELECT id FROM product_variants WHERE sku = 'GUIDE-PDF'")
      .pluck()
      .get() as number
    await setPrices(ctx, {
      priceListPublicId: list.publicId,
      items: [
        {
          variantPublicId: String(
            conn
              .prepare("SELECT public_id FROM product_variants WHERE id = ?")
              .pluck()
              .get(variant),
          ),
          amount: 500,
        },
      ],
    })

    const search = (q: string) =>
      searchOrderVariants(
        { platform: ctx.platform, lang: "en" },
        { channelId: channel.id, lang: "en", q },
      )

    const bySku = await search("GUIDE-PDF")
    expect(bySku.items).toEqual([
      {
        publicId: expect.stringMatching(/^var_/),
        sku: "GUIDE-PDF",
        productName: "Digital Guide",
        variantName: "PDF",
        price: 500,
        currency: "USD",
        thumbnailUrl: null,
      },
    ])
    const byName = await search("digital guide")
    expect(byName.items.map((item) => item.sku).sort()).toEqual(["GUIDE-EPUB", "GUIDE-PDF"])
    expect(created.publicId).toBeTruthy()
    expect(await search("%")).toEqual({ items: [] })
  })
})
