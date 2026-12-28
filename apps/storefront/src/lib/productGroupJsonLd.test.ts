import { expect, it } from "vitest"
import { toProduct } from "./present"
import { productPageJsonLd } from "./productGroupJsonLd"

const variant = (id: string, color: string, amount: number | null, more: object = {}) => ({
  id,
  sku: id.toUpperCase(),
  options: { renk: color, sap: "uzun" },
  prices: amount === null ? [] : [{ minQty: 1, amount }],
  stock: "in_stock",
  images: [],
  ...more,
})
const data = (variants: object[]) =>
  productPageJsonLd({
    product: toProduct({
      product: "prd_1",
      name: "Kupa",
      images: [{ url: "/m/cup.jpg" }],
      options: [
        {
          code: "renk",
          name: "Renk",
          values: [
            { code: "kırmızı", name: "Kırmızı" },
            { code: "mavi", name: "Mavi" },
          ],
        },
        { code: "sap", name: "Sap", values: [{ code: "uzun", name: "Uzun" }] },
      ],
      price: { min: 1000, max: 1200, currency: "TRY" },
      variants,
    }),
    canonicalUrl: "https://shop.test/products/kupa",
    origin: "https://shop.test",
    rating: { average: 5, count: 2 },
  })

it("groups the variants, each with its own address, price, stock and picture", () => {
  const group = data([
    variant("v1", "kırmızı", 1000, { barcode: "4006381333931" }),
    variant("v2", "mavi", 1200, { stock: "out", images: [{ url: "/m/blue.jpg" }] }),
    variant("v3", "mavi", null),
  ])
  expect(group).toMatchObject({
    "@type": "ProductGroup",
    productGroupID: "prd_1",
    url: "https://shop.test/products/kupa",
    variesBy: ["https://schema.org/color"],
    aggregateRating: { reviewCount: 2 },
  })
  expect(group).not.toHaveProperty("offers")
  const variants = group.hasVariant as Record<string, unknown>[]
  expect(variants).toHaveLength(2)
  expect(variants[0]).toMatchObject({
    name: "Kupa - Kırmızı / Uzun",
    sku: "V1",
    gtin: "4006381333931",
    color: "Kırmızı",
    additionalProperty: [{ name: "Sap", value: "Uzun" }],
    image: ["https://shop.test/m/cup.jpg"],
    offers: {
      price: "10.00",
      availability: "https://schema.org/InStock",
      url: "https://shop.test/products/kupa?renk=kirmizi&sap=uzun",
    },
  })
  expect(variants[1]).toMatchObject({
    image: ["https://shop.test/m/blue.jpg"],
    offers: { availability: "https://schema.org/OutOfStock" },
  })
})

it("stays a plain product without a choice or without a price", () => {
  expect(data([variant("v1", "mavi", 1000)])["@type"]).toBe("Product")
  expect(data([variant("v1", "mavi", null), variant("v2", "mavi", null)])["@type"]).toBe("Product")
})
