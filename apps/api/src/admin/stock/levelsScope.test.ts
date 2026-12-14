import { describe, expect, it } from "vitest"
import { scopedAdmin } from "../products/__testing__/scopedAdmin"

/** Both variants stocked in one warehouse linked to the main channel. */
async function stocked() {
  const s = await scopedAdmin(["stock:read", "stock:write"])
  const res = await s.owner.stock.locations.create.$post({
    json: { name: "Depot", channelPriority: 0 },
  })
  expect(res.status).toBe(200)
  const location = ((await res.json()) as { publicId: string }).publicId
  for (const variant of [s.visible.variant, s.hidden.variant]) {
    const adjust = await s.owner.stock.levels.adjust.$post({
      json: { variantPublicId: variant, locationPublicId: location, delta: 5 },
    })
    expect(adjust.status).toBe(200)
  }
  const onHand = (variant: string) =>
    s.h.sqlite.write
      .prepare(
        `SELECT l.on_hand FROM stock_levels l
         JOIN product_variants v ON v.id = l.variant_id WHERE v.public_id = ?`,
      )
      .pluck()
      .get(variant)
  return { ...s, location, onHand }
}

describe("admin stock levels under a products record policy", () => {
  it("lists only in-policy variants", async () => {
    const { scoped, owner, visible } = await stocked()
    const res = await scoped.stock.levels.list.$post({ json: {} })
    expect(res.status).toBe(200)
    const { items } = (await res.json()) as { items: { variantId: string }[] }
    expect(items.map((i) => i.variantId)).toEqual([visible.variant])
    const all = (await (await owner.stock.levels.list.$post({ json: {} })).json()) as {
      items: unknown[]
    }
    expect(all.items).toHaveLength(2)
  })

  it("answers NOT_FOUND to a read or adjust of an out-of-policy variant", async () => {
    const { scoped, visible, hidden, location, onHand } = await stocked()
    const get = (variantPublicId: string) =>
      scoped.stock.levels.get.$post({ json: { variantPublicId } })
    expect((await get(visible.variant)).status).toBe(200)
    expect((await get(hidden.variant)).status).toBe(404)

    const adjust = await scoped.stock.levels.adjust.$post({
      json: { variantPublicId: hidden.variant, locationPublicId: location, delta: 3 },
    })
    expect(adjust.status).toBe(404)
    expect(onHand(hidden.variant)).toBe(5)
  })

  it("skips out-of-policy rows of a CSV import", async () => {
    const { scoped, visible, hidden, location, onHand } = await stocked()
    const csv = `sku,location,on_hand\nVIS-1,${location},9\nHID-1,${location},9`
    const res = await scoped.stock.levels.importCsv.$post({ json: { csv } })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ total: 2, applied: 1, errors: [{ line: 3 }] })
    expect(onHand(visible.variant)).toBe(9)
    expect(onHand(hidden.variant)).toBe(5)
  })
})
