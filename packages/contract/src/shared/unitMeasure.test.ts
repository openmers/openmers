import { expect, it } from "vitest"
import { unitMeasureSchema, unitPrice } from "./unitMeasure"

it("prices a bottle per litre and a pack per 100 grams", () => {
  const per = (quantity: number, unit: string, perQuantity: number, perUnit: string) =>
    unitMeasureSchema.parse({ quantity, unit, perQuantity, perUnit })
  expect(unitPrice(1500, per(750, "ml", 1, "l"))).toBe(2000)
  expect(unitPrice(999, per(0.5, "kg", 100, "g"))).toBe(200)
  expect(unitPrice(600, per(12, "item", 1, "item"))).toBe(50)
})

it("refuses a volume priced per weight", () => {
  const mixed = { quantity: 1, unit: "l", perQuantity: 1, perUnit: "kg" }
  expect(unitMeasureSchema.safeParse(mixed).success).toBe(false)
})
