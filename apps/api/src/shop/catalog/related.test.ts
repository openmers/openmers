import { createProduct, loadChannels, reindexProduct, setRelatedProducts } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { HOST, harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

describe("shop catalog related products", () => {
  it("returns active related products visible in the channel, hiding drafts and other channels", async () => {
    const h = await harness()
    const channel = (await loadChannels(h.platform)).find((c) => c.publicId === h.channel.publicId)
    if (!channel) throw new Error("missing channel")
    const ctx = {
      platform: h.platform,
      channel,
      actor: { type: "admin" as const, id: 1, permissions: new Set(["products:write"]) },
      now: NOW,
      requestId: "req_related",
      lang: "en",
    }
    let seq = 0
    const create = (status: "active" | "draft") =>
      createProduct(ctx, {
        status,
        translations: [{ lang: "en", name: `P${seq}`, slug: `p${seq}` }],
        variants: [{ sku: `SKU-R${++seq}`, taxCategoryCode: "std" }],
      })
    const active = await create("active")
    const draft = await create("draft")
    const hidden = await create("active")
    // Unlink the third target from the current channel and reindex: it must not be related here.
    h.sqlite.write
      .prepare(
        "DELETE FROM product_channels WHERE product_id = (SELECT id FROM products WHERE public_id = ?) AND channel_id = ?",
      )
      .run(hidden.publicId, h.channel.id)
    for (const publicId of [active.publicId, draft.publicId, hidden.publicId]) {
      await reindexProduct(h.platform, publicId)
    }

    await setRelatedProducts(ctx, {
      publicId: h.product,
      relatedProductIds: [active.publicId, draft.publicId, hidden.publicId],
    })
    const res = await h.get(`related?product=${h.product}`)
    expect(res.status).toBe(200)
    const body = (await res.json()) as {
      items: { product: string; slug: string }[]
      nextCursor: null
    }
    expect(body.items.map((item) => item.product)).toEqual([active.publicId])
    expect(body.items[0]?.slug).toBe("p0")
    expect(body.nextCursor).toBeNull()

    const empty = await h.get("related?product=prod_missing")
    expect(empty.status).toBe(200)
    expect(((await empty.json()) as { items: unknown[] }).items).toEqual([])
  })

  it("rejects an unknown channel host and malformed product", async () => {
    const h = await harness()
    const unknown = await h.app.request(
      `http://unknown.test/api/catalog/related?product=${h.product}`,
    )
    expect(unknown.status).toBe(404)
    expect((await h.get("related")).status).toBe(400)
    expect(HOST).toBe("shop.test")
  })
})
