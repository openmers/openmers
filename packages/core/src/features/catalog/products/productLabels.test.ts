import { expect, it } from "vitest"
import { prepare } from "./__testing__/facetValuesHarness"
import { createProduct } from "./createProduct"
import { duplicateProduct } from "./duplicateProduct"
import { getProduct } from "./queries/getProduct"
import { productLabels } from "./queries/productLabels"
import { updateProduct } from "./updateProduct"

it("stores brand, type and tags, copies them and lists the ones in use", async () => {
  const h = await prepare()
  const make = (name: string, vendor: string, tags: string[]) =>
    createProduct(h.ctx, {
      translations: [{ lang: "en", name, slug: name.toLowerCase() }],
      variants: [{ sku: name, taxCategoryCode: "standard", cost: 100 }],
      vendor,
      productType: "Mug",
      googleCategory: "Home > Mugs",
      tags,
    })
  const { publicId } = await make("One", "Acme", ["new", "gift"])
  await make("Two", "Zeta", ["gift"])
  const copy = await duplicateProduct(h.ctx, { publicId })
  expect(await getProduct(h.ctx, copy.publicId)).toMatchObject({
    vendor: "Acme",
    productType: "Mug",
    tags: ["new", "gift"],
    variants: [{ cost: 100, costCurrency: h.ctx.channel.defaultCurrency }],
  })
  expect(await productLabels(h.ctx.platform)).toEqual({
    vendors: ["Acme", "Zeta"],
    types: ["Mug"],
    tags: ["gift", "new"],
    categories: ["Home > Mugs"],
  })
  await updateProduct(h.ctx, { publicId, version: 0, patch: { vendor: null, tags: [] } })
  expect(await getProduct(h.ctx, publicId)).toMatchObject({
    vendor: null,
    productType: "Mug",
    tags: [],
  })
})
