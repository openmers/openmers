import { describe, expect, it } from "vitest"
import { prepare } from "../products/__testing__/facetValuesHarness"
import { createProduct } from "../products/createProduct"
import { duplicateProduct } from "../products/duplicateProduct"
import { getProduct } from "../products/queries/getProduct"
import { addVariant } from "./addVariant"
import { updateVariant } from "./updateVariant"

const product = (sku: string, allowBackorder: boolean) => ({
  translations: [{ lang: "en", name: sku, slug: sku.toLowerCase() }],
  variants: [{ sku, taxCategoryCode: "standard", allowBackorder }],
})

async function shop() {
  const h = await prepare()
  h.conn
    .prepare(
      "INSERT INTO stock_locations (id, public_id, name, created_at, updated_at) VALUES (900, 'loc_900', 'Depot', 1, 1)",
    )
    .run()
  h.conn
    .prepare(
      "INSERT INTO channel_stock_locations (channel_id, location_id, priority, created_at, updated_at) VALUES (?, 900, 0, 1, 1)",
    )
    .run(h.ctx.channel.id)
  const rows = (sku: string) =>
    h.conn
      .prepare(
        "SELECT count(*) FROM stock_levels s JOIN product_variants v ON v.id = s.variant_id WHERE v.sku = ?",
      )
      .pluck()
      .get(sku)
  return { h, rows }
}

describe("a variant sold on backorder that never had stock", () => {
  it("gets a stock row to order from, once, however it came to be", async () => {
    const { h, rows } = await shop()
    const { publicId } = await createProduct(h.ctx, product("PRE", true))
    expect(rows("PRE")).toBe(1)

    await duplicateProduct(h.ctx, { publicId })
    expect(rows("PRE-copy")).toBe(1)

    const plain = await createProduct(h.ctx, product("LATER", false))
    expect(rows("LATER")).toBe(0)
    const variant = (await getProduct(h.ctx, plain.publicId))?.variants[0]
    for (const version of [0, 1]) {
      await updateVariant(h.ctx, {
        publicId: variant?.publicId as string,
        productPublicId: plain.publicId,
        version,
        patch: { allowBackorder: true },
      })
      expect(rows("LATER")).toBe(1)
    }
  })

  it("also when it is added to a product", async () => {
    const { h, rows } = await shop()
    const { publicId } = await createProduct(h.ctx, {
      ...product("S", false),
      options: [
        { code: "size", name: "Size", values: ["s", "m"].map((v) => ({ code: v, name: v })) },
      ],
      variants: [
        {
          sku: "S",
          taxCategoryCode: "standard",
          optionValues: [{ option: "size", value: "s" }],
        },
      ],
    })
    await addVariant(h.ctx, {
      productPublicId: publicId,
      variant: {
        sku: "M",
        taxCategoryCode: "standard",
        allowBackorder: true,
        optionValues: [{ option: "size", value: "m" }],
      },
    })
    expect([rows("S"), rows("M")]).toEqual([0, 1])
  })
})
