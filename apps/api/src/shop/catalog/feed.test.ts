import { reindexProduct } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

type Item = Record<string, unknown> & { variant: string; slug: string }
type Variant = { id: string; sku: string; stock: string; prices: { amount: number }[] }

describe("shop catalog feed", () => {
  it("lists every variant with the number, price and stock of its product page", async () => {
    const h = await harness()
    const feed = (await h.call("feed", {})).json as { items: Item[]; nextCursor: string | null }
    expect(feed.nextCursor).toBeNull()
    const page = (await h.call("product", { slug: feed.items[0]?.slug })).json.product
    expect(feed.items.length).toBe(page.variants.length)
    for (const variant of page.variants as Variant[]) {
      expect(feed.items.find((item) => item.variant === variant.id)).toMatchObject({
        product: page.product,
        name: page.name,
        sku: variant.sku,
        price: variant.prices[0]?.amount ?? null,
        currency: page.price.currency,
        stockBucket: variant.stock,
      })
    }
  })

  it("carries the barcode and the categories of the product", async () => {
    const h = await harness()
    h.sqlite.write.prepare("UPDATE products SET google_category = '212'").run()
    h.sqlite.write.prepare("UPDATE product_variants SET barcode = '4006381333931'").run()
    expect((await h.call("feed", {})).json.items[0]).toMatchObject({
      googleCategory: "212",
      barcode: "4006381333931",
      was: null,
    })
  })

  it("leaves out a product kept from search engines", async () => {
    const h = await harness()
    const [first] = (await h.call("feed", {})).json.items as { product: string }[]
    h.sqlite.write.prepare("UPDATE products SET robots = 'noindex'").run()
    await reindexProduct(h.platform, String(first?.product))
    expect((await h.call("feed", {})).json.items).toEqual([])
  })
})
