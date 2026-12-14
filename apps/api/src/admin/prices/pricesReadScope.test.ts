import { describe, expect, it } from "vitest"
import { scopedAdmin } from "../products/__testing__/scopedAdmin"

describe("admin price reads under a products record policy", () => {
  it("returns price rows of in-policy variants only", async () => {
    const { h, scoped, owner, visible, hidden } = await scopedAdmin(["prices:read"])
    const conn = h.sqlite.write
    const listId = conn
      .prepare(
        `INSERT INTO price_lists (public_id, name, channel_id, currency, type, priority,
           includes_tax, created_at, updated_at)
         VALUES ('pl_main', 'Main', (SELECT id FROM channels WHERE public_id = 'chn_main'),
           'USD', 'base', 0, 1, ?, ?)`,
      )
      .run(1, 1).lastInsertRowid
    const price = conn.prepare(
      `INSERT INTO prices (price_list_id, variant_id, min_qty, amount, currency,
         created_at, updated_at)
       VALUES (?, (SELECT id FROM product_variants WHERE public_id = ?), 1, 500, 'USD', 1, 1)`,
    )
    for (const variant of [visible.variant, hidden.variant]) price.run(listId, variant)

    const json = { variantPublicIds: [visible.variant, hidden.variant] }
    const res = await scoped.prices.get.$post({ json })
    expect(res.status).toBe(200)
    const rows = (await res.json()) as { variant: string }[]
    expect(rows.map((r) => r.variant)).toEqual([visible.variant])
    expect((await (await owner.prices.get.$post({ json })).json()) as unknown[]).toHaveLength(2)
  })

  it("lists only in-policy variants without a price", async () => {
    const { h, scoped, owner, visible } = await scopedAdmin(["prices:read"])
    // The list only covers active products; with no default list every active variant is unpriced.
    h.sqlite.write.prepare("UPDATE products SET status = 'active'").run()
    const res = await scoped.prices.noPrice.$post({ json: {} })
    expect(res.status).toBe(200)
    const { items } = (await res.json()) as { items: { variantPublicId: string }[] }
    expect(items.map((i) => i.variantPublicId)).toEqual([visible.variant])
    const all = (await (await owner.prices.noPrice.$post({ json: {} })).json()) as {
      items: unknown[]
    }
    expect(all.items).toHaveLength(2)
  })
})
