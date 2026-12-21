import { describe, expect, it } from "vitest"
import { prepare } from "../products/__testing__/facetValuesHarness"
import { createProduct } from "../products/createProduct"
import { getProduct } from "../products/queries/getProduct"
import { addVariant } from "./addVariant"
import { removeVariant } from "./removeVariant"

describe("removeVariant", () => {
  it("leaves no audit row or job when the last variant is refused", async () => {
    const h = await prepare()
    const product = await createProduct(h.ctx, {
      translations: [{ lang: "en", name: "Shirt", slug: "shirt" }],
      variants: [{ sku: "SH-1", taxCategoryCode: "standard" }],
    })
    const variant = (await getProduct(h.ctx, product.publicId))?.variants[0]
    if (!variant) throw new Error("no variant")
    h.conn.prepare("DELETE FROM outbox").run()
    const count = (sql: string) => h.conn.prepare(sql).pluck().get() as number

    await expect(
      removeVariant(h.ctx, {
        publicId: variant.publicId,
        productPublicId: product.publicId,
        version: variant.version,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" })
    expect(count("SELECT count(*) FROM audit_log WHERE action = 'products:delete'")).toBe(0)
    expect(count("SELECT count(*) FROM outbox WHERE kind = 'reindex'")).toBe(0)

    await addVariant(h.ctx, {
      productPublicId: product.publicId,
      variant: { sku: "SH-2", taxCategoryCode: "standard" },
    })
    h.conn.prepare("DELETE FROM outbox").run()
    await removeVariant(h.ctx, {
      publicId: variant.publicId,
      productPublicId: product.publicId,
      version: variant.version,
    })
    expect(count("SELECT count(*) FROM audit_log WHERE action = 'products:delete'")).toBe(1)
    expect(count("SELECT count(*) FROM outbox WHERE kind = 'reindex'")).toBe(1)
  })
})
