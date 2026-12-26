import { describe, expect, it } from "vitest"
import { tierChanges, toTierRows } from "./quantityPrices"

const stored = [
  { minQty: 50, amount: 800 },
  { minQty: 10, amount: 900 },
]

describe("quantity prices", () => {
  it("shows the stored prices from the lowest quantity", () => {
    expect(toTierRows(stored, "USD").map(({ from, price }) => [from, price])).toEqual([
      ["10", "9.00"],
      ["50", "8.00"],
    ])
  })

  it("writes only what changed and clears a moved or removed quantity", () => {
    const rows = [
      { id: "a", from: "10", price: "9.00" },
      { id: "b", from: "60", price: "7.5" },
    ]
    expect(tierChanges(rows, stored, "USD")).toEqual({
      set: [{ minQty: 60, amount: 750 }],
      cleared: [50],
    })
  })

  it("refuses a quantity below 2, a repeated one and a bad price", () => {
    const row = (from: string, price = "1") => ({ id: from + price, from, price })
    for (const rows of [[row("1")], [row("5"), row("5", "2")], [row("5", "x")], [row("")]]) {
      expect(tierChanges(rows, [], "USD")).toHaveProperty("problem")
    }
  })
})
