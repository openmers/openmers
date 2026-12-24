import { describe, expect, it } from "vitest"
import type { CartData } from "./cartView"
import { readTip, toTipModel } from "./checkoutTip"

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

describe("checkout tip", () => {
  it("reads a share, an amount in the currency's own decimals and no tip", () => {
    expect(readTip(form({ tip: "15" }))).toEqual({ percent: 15 })
    expect(readTip(form({ tip: "amount", amount: "12,5", digits: "2" }))).toEqual({ amount: 1250 })
    expect(readTip(form({ tip: "amount", amount: "500", digits: "0" }))).toEqual({ amount: 500 })
    expect(readTip(form({ tip: "none", amount: "4" }))).toBeNull()
    expect(readTip(form({ tip: "amount", amount: "a lot", digits: "2" }))).toBeUndefined()
  })

  it("shows what is chosen, and nothing where the shop takes no tips", () => {
    const cart = { currency: "USD", tipPercent: null, totals: { tip: 250 } } as CartData
    expect(toTipModel(cart, null, "en")).toBeNull()
    const model = toTipModel(cart, [10], "tr")
    expect(model?.amountText).toBe("2.50")
    expect(model?.options[1]?.label).toBe("%10")
    expect(model?.options.find((option) => option.selected)?.value).toBe("amount")
  })
})
