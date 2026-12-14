import { describe, expect, it } from "vitest"
import { scopedAdmin } from "./__testing__/scopedAdmin"

const item = (suffix: string, sku: string) => ({
  translations: [{ lang: "en", name: `Product ${suffix}`, slug: `product-${suffix}` }],
  variants: [{ sku, taxCategoryCode: "standard" }],
})
const csv = (...rows: string[]) => ["sku,name,taxCategoryCode", ...rows].join("\n")
type Bulk = ({ ok: true; value: { status?: string } } | { ok: false; code: string })[]
const outcomes = async (res: Response) =>
  ((await res.json()) as Bulk).map((r) => (r.ok ? (r.value.status ?? "ok") : r.code))

/**
 * The scoped admin's policy only lets products on the `secondary` channel through, and the request
 * channel is `main`: a product they create would be outside it, so every create path refuses it.
 */
async function setup() {
  const ctx = await scopedAdmin(["products:read", "products:write"])
  const conn = ctx.h.sqlite.write
  const counts = () =>
    conn
      .prepare(
        `SELECT (SELECT count(*) FROM products) AS products,
                (SELECT count(*) FROM product_variants) AS variants,
                (SELECT count(*) FROM product_channels) AS links,
                (SELECT count(*) FROM audit_log) AS audit,
                (SELECT count(*) FROM outbox) AS outbox`,
      )
      .get() as { products: number; variants: number; links: number; audit: number; outbox: number }
  /** Points the policy at the request channel, which every new product is linked to. */
  const allowMain = () =>
    conn
      .prepare(
        `UPDATE access_policies SET condition = json_object('channel',
           (SELECT id FROM channels WHERE public_id = 'chn_main')) WHERE public_id = 'pol_scoped'`,
      )
      .run()
  return { ...ctx, counts, allowMain, products: ctx.scoped.products }
}

describe("products record policy on creates", () => {
  it("refuses create and duplicate outside the policy and leaves nothing behind", async () => {
    const { products, visible, counts } = await setup()
    const before = counts()
    const created = await products.create.$post({ json: item("new", "NEW-1") })
    expect(created.status).toBe(403)
    expect(((await created.json()) as { code: string }).code).toBe("FORBIDDEN")
    // The copy is linked to the request channel only, so even an in-scope source cannot be copied.
    const copy = await products.duplicate.$post({ json: { publicId: visible.publicId } })
    expect(copy.status).toBe(403)
    expect(counts()).toEqual(before)
  })

  it("refuses each new entry of createMany, upsertMany and the CSV import, preview included", async () => {
    const { products, counts } = await setup()
    const before = counts()
    const many = await products.createMany.$post({
      json: { items: [item("a", "NEW-A"), item("b", "NEW-B")] },
    })
    expect(await outcomes(many)).toEqual(["FORBIDDEN", "FORBIDDEN"])
    const upsert = await products.upsertMany.$post({
      json: { items: [item("visible-2", "VIS-1"), item("c", "NEW-C")] },
    })
    expect(await outcomes(upsert)).toEqual(["updated", "FORBIDDEN"])
    for (const dryRun of [true, false]) {
      const res = await products.importCsv.$post({
        json: { csv: csv("NEW-D,Dee,standard", "VIS-1,Product visible-2,standard"), dryRun },
      })
      const { rows } = (await res.json()) as { rows: { ok: boolean; code?: string }[] }
      expect(rows.map((r) => (r.ok ? "ok" : r.code))).toEqual(["FORBIDDEN", "ok"])
    }
    const { products: n, variants, links } = counts() as typeof before
    expect({ products: n, variants, links }).toEqual({
      products: before.products,
      variants: before.variants,
      links: before.links,
    })
  })

  it("lets creates through when the new product matches the policy", async () => {
    const { products, allowMain, visible } = await setup()
    allowMain()
    expect((await products.create.$post({ json: item("new", "NEW-1") })).status).toBe(200)
    expect((await products.duplicate.$post({ json: { publicId: visible.publicId } })).status).toBe(
      200,
    )
    const preview = await products.importCsv.$post({
      json: { csv: csv("NEW-E,Ee,standard"), dryRun: true },
    })
    const { rows } = (await preview.json()) as { rows: { status?: string }[] }
    expect(rows[0]?.status).toBe("created")
    const many = await products.createMany.$post({ json: { items: [item("f", "NEW-F")] } })
    expect(await outcomes(many)).toEqual(["ok"])
  })
})
