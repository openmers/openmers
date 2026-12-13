import {
  addCollectionProducts,
  createCollection,
  createProduct,
  reindexProduct,
  reorderCollectionProducts,
} from "@openmers/core"
import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

describe("shop collection listing order", () => {
  it("lists a collection in its manual order by default, across pages", async () => {
    const h = await harness()
    const ctx = {
      platform: h.platform,
      channel: h.channel,
      actor: { type: "admin" as const, id: 1, permissions: new Set(["products:write"]) },
      now: NOW,
      requestId: "req_order",
      lang: "en",
    }
    const floor = await createProduct(ctx, {
      status: "active",
      translations: [{ lang: "en", name: "Floor Lamp", slug: "floor-lamp" }],
      variants: [{ sku: "LAMP-2", taxCategoryCode: "std" }],
    })
    const collection = await createCollection(ctx, {
      translations: [{ lang: "en", name: "Lamps" }],
    })
    // Added in this order: the newer product first.
    await addCollectionProducts(ctx, {
      publicId: collection.publicId,
      productPublicIds: [floor.publicId, h.product],
    })
    const reindex = async () => {
      await reindexProduct(h.platform, h.product)
      await reindexProduct(h.platform, floor.publicId)
    }
    await reindex()
    const products = async (input: Record<string, unknown> = {}) => {
      const res = await h.call("list", { collection: collection.publicId, ...input })
      expect(res.status).toBe(200)
      return res.json as { items: { product: string }[]; nextCursor: string | null }
    }
    expect((await products()).items.map((item) => item.product)).toEqual([
      floor.publicId,
      h.product,
    ])

    await reorderCollectionProducts(ctx, {
      publicId: collection.publicId,
      productPublicId: h.product,
      position: 0,
    })
    await reindex()
    const first = await products({ limit: 1 })
    expect(first.items.map((item) => item.product)).toEqual([h.product])
    const second = await products({ limit: 1, cursor: first.nextCursor })
    expect(second.items.map((item) => item.product)).toEqual([floor.publicId])
    expect(second.nextCursor).toBeNull()

    // A named sort ignores the manual order.
    const byName = await products({ sort: "name" })
    expect(byName.items.map((item) => item.product)).toEqual([h.product, floor.publicId])
  })
})
