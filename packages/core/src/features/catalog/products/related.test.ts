import { openTestDb } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { createDefaultChannel, loadChannels } from "../../channels"
import { createProduct } from "./createProduct"
import { getRelatedProducts, MAX_RELATED_PRODUCTS, setRelatedProducts } from "./related"
import type { CatalogCtx } from "./types"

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
  const channel = (await loadChannels(p)).find((entry) => entry.publicId === "chn_main")
  if (!channel) throw new Error("missing channel")
  const ctx: CatalogCtx = {
    platform: p,
    channel,
    actor: { type: "admin", id: 1, permissions: new Set(["products:write"]) },
    now: NOW,
    requestId: "req_related",
    lang: "en",
  }
  let seq = 0
  const product = async (slug: string, status: "active" | "draft" | "archived" = "active") => {
    seq += 1
    const created = await createProduct(ctx, {
      status,
      translations: [{ lang: "en", name: slug, slug }],
      variants: [{ sku: `SKU-${seq}`, taxCategoryCode: "standard" }],
    })
    return created.publicId
  }
  return { conn, ctx, product }
}

describe("product related links", () => {
  it("sets and gets related ids in order", async () => {
    const { ctx, product } = await prepare()
    const main = await product("main")
    const first = await product("first")
    const second = await product("second")

    const saved = await setRelatedProducts(ctx, {
      publicId: main,
      relatedProductIds: [second, first],
    })
    expect(saved).toEqual({ publicId: main, relatedProductIds: [second, first] })
    expect(await getRelatedProducts(ctx, main)).toEqual([second, first])
    expect(await getRelatedProducts(ctx, "prod_missing")).toBeNull()
  })

  it("rejects a self link and more than the cap", async () => {
    const { ctx, product } = await prepare()
    const main = await product("main")
    await expect(
      setRelatedProducts(ctx, { publicId: main, relatedProductIds: [main] }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })

    const tooMany = Array.from(
      { length: MAX_RELATED_PRODUCTS + 1 },
      (_, index) => `prod_${String(index).padStart(8, "0")}`,
    )
    await expect(
      setRelatedProducts(ctx, { publicId: main, relatedProductIds: tooMany }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
  })

  it("ignores missing and archived targets and hides archived links on get", async () => {
    const { conn, ctx, product } = await prepare()
    const main = await product("main")
    const kept = await product("kept")
    const archived = await product("archived", "archived")
    const laterArchived = await product("later")

    const saved = await setRelatedProducts(ctx, {
      publicId: main,
      relatedProductIds: ["prod_missing", archived, kept, laterArchived],
    })
    expect(saved.relatedProductIds).toEqual([kept, laterArchived])
    expect(await getRelatedProducts(ctx, main)).toEqual([kept, laterArchived])

    conn.prepare("UPDATE products SET status = 'archived' WHERE public_id = ?").run(laterArchived)
    expect(await getRelatedProducts(ctx, main)).toEqual([kept])
  })
})
