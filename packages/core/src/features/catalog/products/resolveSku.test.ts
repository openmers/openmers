import { describe, expect, it } from "vitest"
import { addVariant } from "../variants/addVariant"
import { prepare } from "./__testing__/facetValuesHarness"
import { createProduct } from "./createProduct"

describe("generated SKUs", () => {
  const values = ["s", "m"].map((code) => ({ code, name: code.toUpperCase() }))
  const variant = (value: string, sku?: string) => ({
    sku,
    taxCategoryCode: "standard",
    optionValues: [{ option: "size", value }],
  })

  it("come from the slug and the option values, and step around taken ones", async () => {
    const h = await prepare()
    const skus = () => h.conn.prepare("SELECT sku FROM product_variants ORDER BY id").pluck().all()
    const input = {
      translations: [{ lang: "en", name: "Linen Shirt" }],
      options: [{ code: "size", name: "Size", values }],
    }
    const first = await createProduct(h.ctx, { ...input, variants: [variant("s", " MINE ")] })
    await addVariant(h.ctx, { productPublicId: first.publicId, variant: variant("m") })
    // the second product gets the slug `linen-shirt-2`
    await createProduct(h.ctx, { ...input, variants: [variant("s"), variant("m", "")] })
    await createProduct(h.ctx, {
      translations: [{ lang: "en", name: "Other", slug: "linen" }],
      variants: [{ sku: "LINEN", taxCategoryCode: "standard" }],
    })
    await createProduct(h.ctx, {
      translations: [{ lang: "tr", name: "Linen" }],
      variants: [{ taxCategoryCode: "standard" }],
    })
    expect(skus()).toEqual([
      "MINE",
      "LINEN-SHIRT-M",
      "LINEN-SHIRT-2-S",
      "LINEN-SHIRT-2-M",
      "LINEN",
      "LINEN-2",
    ])
  })
})
