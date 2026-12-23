import { describe, expect, it } from "vitest"
import type { VariantModel } from "./present"
import { pickVariant } from "./variantPicker"

const variant = (id: string, options: Record<string, string>, inStock = true): VariantModel => ({
  id,
  sku: id,
  label: id,
  priceText: "",
  inStock,
  options,
  images: [],
  contents: [],
})
const values = (...codes: string[]) => codes.map((code) => ({ code, name: code.toUpperCase() }))
const options = [
  { code: "size", name: "Size", values: values("s", "m", "xl") },
  { code: "color", name: "Color", values: values("red", "blue") },
]
const variants = [
  variant("s-red", { size: "s", color: "red" }, false),
  variant("s-blue", { size: "s", color: "blue" }),
  variant("m-red", { size: "m", color: "red" }),
]

describe("pickVariant", () => {
  it("starts on the first variant in stock and links the rest of the grid", () => {
    const { current, groups } = pickVariant({ variants, options }, "gone")
    expect(current?.id).toBe("s-blue")
    // XL has no variant, so it is not offered; M in blue does not exist, so M leads to red
    expect(groups[0]?.values).toEqual([
      { name: "S", href: "?variant=s-blue#options", selected: true, inStock: true },
      { name: "M", href: "?variant=m-red#options", selected: false, inStock: true },
    ])
    expect(groups[1]?.values[0]).toMatchObject({ href: "?variant=s-red#options", inStock: false })
  })

  it("shows the asked variant even when it is sold out", () => {
    expect(pickVariant({ variants, options }, "s-red").current?.id).toBe("s-red")
  })

  it("needs no picker for a single variant and lists variants without options", () => {
    expect(pickVariant({ variants: variants.slice(0, 1), options }, null).groups).toEqual([])
    const bare = pickVariant({ variants, options: [] }, null)
    expect(bare.groups[0]?.values.map((item) => item.name)).toEqual(["s-red", "s-blue", "m-red"])
    expect(pickVariant({ variants: [], options: [] }, null).current).toBeUndefined()
  })
})
