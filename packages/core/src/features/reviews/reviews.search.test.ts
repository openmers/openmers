import { describe, expect, it } from "vitest"
import { NOW, reviewSetup } from "./__testing__/seed"
import { listReviews } from "./moderation"
import { createReview } from "./reviews"

describe("reviews search", () => {
  it("filters the moderation queue by rating and by product name, title or body text", async () => {
    const s = await reviewSetup()
    s.conn
      .prepare("UPDATE product_translations SET name = 'Velvet 50%_Lamp' WHERE product_id = ?")
      .run(s.product.id)
    s.conn
      .prepare(
        `INSERT INTO product_translations (product_id, lang, name, slug, created_at, updated_at)
         VALUES (?, 'tr', 'Kadife Lamba', 'kadife-lamba', ?, ?)`,
      )
      .run(s.product.id, NOW, NOW)
    s.conn
      .prepare(
        `INSERT INTO product_translations
           (product_id, lang, channel_id, name, slug, created_at, updated_at)
         VALUES (?, 'en', ?, 'Kanal Ozel', 'kanal-ozel', ?, ?)`,
      )
      .run(s.other.id, s.channelId, NOW, NOW)
    const ids: string[] = []
    const rows = [
      { productId: s.product.publicId, rating: 5, title: "Great", body: "Bright light" },
      { productId: s.other.publicId, rating: 2, title: "Meh", body: "Too dim" },
      { productId: s.other.publicId, rating: 5, title: "Sturdy", body: "Solid build" },
    ]
    for (const [i, row] of rows.entries()) {
      const c = s.customer()
      const { id } = await createReview(
        s.platform,
        { customerId: c.id, channelId: s.channelId },
        { ...row, locale: "en" },
        NOW + i,
      )
      ids.push(id)
    }
    const list = async (input: { q?: string; rating?: number }) =>
      (await listReviews(s.platform, { channelId: s.channelId, ...input })).items.map((r) => r.id)
    expect(await list({ rating: 5 })).toEqual([ids[2], ids[0]])
    expect(await list({ q: "velvet" })).toEqual([ids[0]])
    expect(await list({ q: "kadife" })).toEqual([ids[0]])
    expect(await list({ q: "kanal ozel" })).toEqual([ids[2], ids[1]])
    expect(await list({ q: "50%_" })).toEqual([ids[0]])
    expect(await list({ q: "%" })).toEqual([ids[0]])
    expect(await list({ q: "dim" })).toEqual([ids[1]])
    expect(await list({ q: "sturdy" })).toEqual([ids[2]])
    expect(await list({ q: "  " })).toHaveLength(3)
    expect(await list({ q: "great", rating: 2 })).toEqual([])
  })
})
