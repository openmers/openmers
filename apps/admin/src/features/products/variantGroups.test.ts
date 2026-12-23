import { describe, expect, it } from "vitest"
import type { ProductDetail } from "./productFormState"
import { bulkPatch, bulkPrice, emptyBulk } from "./variantBulk"
import { findVariants, groupVariants } from "./variantGroups"

const option = (code: string, ...names: string[]) => ({
  code,
  name: code,
  position: 0,
  values: names.map((name, position) => ({ code: name.toLowerCase(), name, position })),
})
const options = [option("size", "S", "M"), option("color", "Red", "Blue")]
const variant = (size: string | null, color: string) =>
  ({
    publicId: `${size}-${color}`,
    sku: `SKU-${size}-${color}`,
    barcode: null,
    optionValues: [
      ...(size ? [{ option: "size", value: size }] : []),
      { option: "color", value: color },
    ],
  }) as unknown as ProductDetail["variants"][number]
const variants = [
  variant("m", "red"),
  variant("s", "red"),
  variant("s", "blue"),
  variant(null, "red"),
]

describe("variant list", () => {
  it("groups by an option in the option's order and keeps the ones without it", () => {
    const groups = groupVariants(variants, options, "size")
    expect(groups.map((g) => [g.label, g.variants.length])).toEqual([
      ["S", 2],
      ["M", 1],
      ["Not set", 1],
    ])
    expect(groupVariants(variants, options, null)).toHaveLength(1)
  })

  it("finds by option names and SKU, every word", () => {
    expect(findVariants(variants, options, "s blue").map((v) => v.publicId)).toEqual(["s-blue"])
    expect(findVariants(variants, options, "sku-m")).toHaveLength(1)
    expect(findVariants(variants, options, " ")).toHaveLength(4)
  })
})

describe("bulk values", () => {
  it("sends only what was filled in", () => {
    const values = { ...emptyBulk, cost: "450", trackInventory: "no", price: "12.5" }
    expect(bulkPatch(values, { giftCard: false })).toEqual({ cost: 450, trackInventory: false })
    expect(bulkPatch(values, { giftCard: true })).toEqual({ cost: 450 })
    expect(bulkPatch(emptyBulk, { giftCard: false })).toEqual({})
    expect(bulkPrice(values, "USD")).toEqual({ amount: 1250, before: undefined })
    expect(bulkPrice({ ...values, price: "x" }, "USD").amount).toBeNull()
  })
})
