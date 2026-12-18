import { openTestDb } from "@openmers/test-utils"
import { afterEach, describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import type { CatalogCtx, CreateProductInput } from "../products/types"
import { findUnknownTaxCategories } from "./unknownTaxCategories"

const NOW = 1_700_000_000_000

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function prepare() {
  const conn = openTestDb()
  closers.push(() => conn.close())
  const platform = sqlitePlatform(conn)
  await createDefaultChannel(
    platform,
    { publicId: "chn_main", code: "main", domain: "shop.test" },
    NOW,
  )
  conn
    .prepare(
      "INSERT INTO tax_categories (code, name, created_at, updated_at) VALUES ('standard', 'S', ?, ?)",
    )
    .run(NOW, NOW)
  const channel = (await loadChannels(platform))[0]
  if (!channel) throw new Error("no default channel")
  const ctx: CatalogCtx = {
    platform,
    channel,
    lang: "en",
    actor: { type: "admin", id: 1, permissions: new Set(["products:write"]) },
    now: NOW,
    requestId: "req_tax_preview",
  }
  return { ctx }
}

const entry = (sku: string, taxCategoryCode: string): CreateProductInput => ({
  translations: [{ lang: "en", name: sku }],
  variants: [{ sku, taxCategoryCode }],
})

describe("findUnknownTaxCategories", () => {
  it("reports the first unknown code per entry, with index", async () => {
    const { ctx } = await prepare()
    const found = await findUnknownTaxCategories(ctx, [
      entry("SKU-A", "standard"),
      entry("SKU-B", "missing-one"),
      entry("SKU-C", "missing-one"),
    ])
    expect(found).toEqual([
      { index: 1, code: "missing-one" },
      { index: 2, code: "missing-one" },
    ])
  })

  it("returns nothing when every code exists", async () => {
    const { ctx } = await prepare()
    expect(await findUnknownTaxCategories(ctx, [entry("SKU-A", "standard")])).toEqual([])
  })
})
