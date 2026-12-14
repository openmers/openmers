import { describe, expect, it } from "vitest"
import { NOW } from "../products/__testing__/harness"
import { scopedAdmin } from "../products/__testing__/scopedAdmin"

/** Reviews enabled and one pending review on each product. */
async function reviewed() {
  const s = await scopedAdmin(["reviews:moderate"])
  const enable = await s.h.call("reviews/settings/update", { enabled: true }, s.ownerCookie)
  expect(enable.status).toBe(200)
  const insert = s.h.sqlite.write.prepare(
    `INSERT INTO bia_reviews_reviews (public_id, product_id, rating, body, display_name, locale,
       created_at, updated_at)
     VALUES (?, (SELECT id FROM products WHERE public_id = ?), 5, 'Nice', 'Ada', 'en', ?, ?)`,
  )
  insert.run("rev_visible", s.visible.publicId, NOW, NOW)
  insert.run("rev_hidden", s.hidden.publicId, NOW, NOW)
  const status = (id: string) =>
    s.h.sqlite.write
      .prepare("SELECT status FROM bia_reviews_reviews WHERE public_id = ?")
      .pluck()
      .get(id)
  return { ...s, status }
}

describe("admin reviews under a products record policy", () => {
  it("lists only reviews of in-policy products", async () => {
    const { scoped, owner } = await reviewed()
    const res = await scoped.reviews.list.$post({ json: {} })
    expect(res.status).toBe(200)
    const { items } = (await res.json()) as { items: { id: string }[] }
    expect(items.map((i) => i.id)).toEqual(["rev_visible"])
    const all = (await (await owner.reviews.list.$post({ json: {} })).json()) as {
      items: unknown[]
    }
    expect(all.items).toHaveLength(2)
  })

  it("answers NOT_FOUND to moderating a review of an out-of-policy product", async () => {
    const { scoped, status } = await reviewed()
    const one = await scoped.reviews.moderate.$post({
      json: { id: "rev_hidden", status: "approved" },
    })
    expect(one.status).toBe(404)
    const many = await scoped.reviews.moderateMany.$post({
      json: { ids: ["rev_visible", "rev_hidden"], status: "approved" },
    })
    expect(many.status).toBe(404)
    expect(status("rev_hidden")).toBe("pending")
    expect(status("rev_visible")).toBe("pending")

    const allowed = await scoped.reviews.moderate.$post({
      json: { id: "rev_visible", status: "approved" },
    })
    expect(allowed.status).toBe(200)
    expect(status("rev_visible")).toBe("approved")
  })
})
