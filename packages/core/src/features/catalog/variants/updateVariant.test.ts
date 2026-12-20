import { describe, expect, it } from "vitest"
import { prepare } from "../products/__testing__/facetValuesHarness"
import { createProduct } from "../products/createProduct"
import { getProduct } from "../products/queries/getProduct"
import { updateVariant } from "./updateVariant"

async function seeded() {
  const h = await prepare()
  const first = await createProduct(h.ctx, {
    translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
    variants: [{ sku: "SH-1", taxCategoryCode: "standard" }],
  })
  const second = await createProduct(h.ctx, {
    translations: [{ lang: "en", name: "Hat", slug: "hat" }],
    variants: [{ sku: "HT-1", taxCategoryCode: "standard" }],
  })
  const variant = (await getProduct(h.ctx, first.publicId))?.variants[0]
  if (!variant) throw new Error("no variant")
  // Drop the pending reindex of createProduct so the update's own job is observable.
  h.conn.prepare("DELETE FROM outbox").run()
  const auditCount = () =>
    (h.conn
      .prepare("SELECT count(*) FROM audit_log WHERE entity_public_id = ?")
      .pluck()
      .get(variant.publicId) as number) ?? 0
  const reindexedProducts = () =>
    (
      h.conn.prepare("SELECT payload FROM outbox WHERE kind = 'reindex'").pluck().all() as string[]
    ).map((payload) => (JSON.parse(payload) as { product: string }).product)
  return { h, first, second, variant, auditCount, reindexedProducts }
}

describe("updateVariant ownership", () => {
  it("rejects a mismatched productPublicId and leaves the variant unchanged", async () => {
    const { h, first, second, variant, auditCount, reindexedProducts } = await seeded()
    const before = await getProduct(h.ctx, first.publicId)

    await expect(
      updateVariant(h.ctx, {
        publicId: variant.publicId,
        productPublicId: second.publicId,
        version: 0,
        patch: { sku: "HIJACKED" },
      }),
    ).rejects.toMatchObject({ code: expect.stringMatching(/^(NOT_FOUND|CONFLICT)$/) })

    const after = await getProduct(h.ctx, first.publicId)
    expect(after?.variants[0]).toEqual(before?.variants[0])
    expect(auditCount()).toBe(0)
    expect(reindexedProducts()).toEqual([])
  })

  it("updates, audits and reindexes when the product matches", async () => {
    const { h, first, variant, auditCount, reindexedProducts } = await seeded()

    const result = await updateVariant(h.ctx, {
      publicId: variant.publicId,
      productPublicId: first.publicId,
      version: 0,
      patch: { sku: "SH-1-NEW" },
    })

    expect(result).toEqual({ publicId: variant.publicId, version: 1 })
    const after = await getProduct(h.ctx, first.publicId)
    expect(after?.variants[0]).toMatchObject({ sku: "SH-1-NEW", version: 1 })
    expect(auditCount()).toBe(1)
    expect(reindexedProducts()).toEqual([first.publicId])
  })
})
