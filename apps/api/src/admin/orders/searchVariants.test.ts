import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

describe("admin order variant search", () => {
  it("finds a variant without a stock record by SKU and by product name", async () => {
    const h = await commerceHarness(closers)
    const a = await admin(h)
    const created = await a.call("admin/products/create", {
      status: "active",
      translations: [{ lang: "en", name: "Digital Guide", slug: "digital-guide" }],
      variants: [{ sku: "GUIDE-PDF", taxCategoryCode: "standard", fulfillmentType: "digital" }],
    })
    expect(created.status).toBe(200)
    const variantPublicId = created.json.publicId as string
    const detail = await a.call("admin/products/get", { publicId: variantPublicId })
    const variant = detail.json.variants[0].publicId as string

    const bySku = await a.call("admin/orders/searchVariants", { q: "GUIDE-PDF" })
    expect(bySku.status).toBe(200)
    expect(bySku.json.items).toEqual([
      {
        publicId: variant,
        sku: "GUIDE-PDF",
        productName: "Digital Guide",
        variantName: "",
        price: null,
        currency: "USD",
        thumbnailUrl: null,
      },
    ])
    const byName = await a.call("admin/orders/searchVariants", { q: "digital guide" })
    expect(byName.json.items.map((item: { sku: string }) => item.sku)).toEqual(["GUIDE-PDF"])
    const byId = await a.call("admin/orders/searchVariants", { q: variant })
    expect(byId.json.items.map((item: { sku: string }) => item.sku)).toEqual(["GUIDE-PDF"])
    expect(
      h.one<number>(
        "SELECT count(*) FROM stock_levels WHERE variant_id = (SELECT id FROM product_variants WHERE sku = 'GUIDE-PDF')",
      ),
    ).toBe(0)
  })
})
