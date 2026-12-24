import {
  addCollectionProducts,
  createCollection,
  createProduct,
  getCollection,
  mediaUsage,
  reindexProduct,
  updateCollection,
} from "@openmers/core"
import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

async function setup() {
  const h = await harness()
  const ctx = {
    platform: h.platform,
    channel: h.channel,
    actor: { type: "admin" as const, id: 1, permissions: new Set(["products:write"]) },
    now: NOW,
    requestId: "req_look",
    lang: "en",
  }
  const seedMedia = (id: string, mime: string) => {
    const row = h.sqlite.write
      .prepare(
        `INSERT INTO media (public_id, status, bucket, key, mime, width, height, sizes, created_at, updated_at)
         VALUES (?, 'ready', 'public', ?, ?, 800, 600, '[320]', ?, ?)`,
      )
      .run(id, `public/media/${id}`, mime, NOW, NOW)
    h.sqlite.write
      .prepare("INSERT INTO media_channels (media_id, channel_id, created_at) VALUES (?, ?, ?)")
      .run(row.lastInsertRowid, h.channel.id, NOW)
  }
  seedMedia("med_lamps", "image/png")
  seedMedia("med_doc", "application/pdf")
  return { h, ctx }
}

describe("collection image and order", () => {
  it("reaches the shop, and a file that is no image is refused", async () => {
    const { h, ctx } = await setup()
    const { publicId } = await createCollection(ctx, {
      translations: [{ lang: "en", name: "Lamps", slug: "lamps" }],
      imageMediaId: "med_lamps",
      defaultSort: "price_desc",
    })
    const page = async () => (await h.call("collection", { slug: "lamps" })).json
    expect(await page()).toMatchObject({
      image: { url: expect.stringContaining("med_lamps"), alt: "Lamps" },
      defaultSort: "price_desc",
    })
    expect(await mediaUsage(ctx, { id: "med_lamps" })).toMatchObject([
      { kind: "collection", id: publicId },
    ])

    await expect(
      updateCollection(ctx, { publicId, version: 0, patch: { imageMediaId: "med_doc" } }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    await updateCollection(ctx, { publicId, version: 0, patch: { imageMediaId: null } })
    expect(await page()).toMatchObject({ image: null, defaultSort: "price_desc" })
    expect(await getCollection(ctx, publicId)).toMatchObject({ imageMediaId: null, imageUrl: null })
  })

  it("lists the dearest first with price_desc, page by page", async () => {
    const { h, ctx } = await setup()
    const floor = await createProduct(ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Floor Lamp", slug: "floor-lamp" }],
      variants: [{ sku: "LAMP-2", taxCategoryCode: "std" }],
    })
    const { publicId } = await createCollection(ctx, {
      translations: [{ lang: "en", name: "Lamps" }],
    })
    await addCollectionProducts(ctx, { publicId, productPublicIds: [h.product, floor.publicId] })
    await reindexProduct(h.platform, h.product)
    await reindexProduct(h.platform, floor.publicId)
    const price = h.sqlite.write.prepare(
      "UPDATE catalog_index SET price_min = ? WHERE product_id = (SELECT id FROM products WHERE public_id = ?)",
    )
    price.run(100, h.product)
    price.run(900, floor.publicId)

    const list = async (input: Record<string, unknown>) =>
      (await h.call("list", { collection: publicId, limit: 1, ...input })).json as {
        items: { product: string }[]
        nextCursor: string | null
      }
    const first = await list({ sort: "price_desc" })
    expect(first.items.map((item) => item.product)).toEqual([floor.publicId])
    const second = await list({ sort: "price_desc", cursor: first.nextCursor })
    expect(second.items.map((item) => item.product)).toEqual([h.product])
  })
})
