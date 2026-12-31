import { describe, expect, it } from "vitest"
import type { ActionDef, PromoLine } from "../../types"
import { productSet } from "./productSet"
import { tieredPrice } from "./tieredPrice"

const line = (productId: number, quantity: number, unit: number, key = `p${productId}`) => {
  const amount = quantity * unit
  const entry: PromoLine = {
    key,
    productId,
    variantId: productId,
    quantity,
    amount,
    priceType: "base",
  }
  return { line: entry, remaining: amount }
}
const run = <A>(def: ActionDef<A>, args: unknown, ...lines: ReturnType<typeof line>[]) =>
  Object.fromEntries(
    def
      .run(def.args.parse(args), { lines, shipping: 0 })
      .map((d) => [d.target === "line" ? d.lineKey : "", d.amount]),
  )

describe("tieredPrice", () => {
  const tiers = [
    { quantity: 2, bp: 1000 },
    { quantity: 3, bp: 2000 },
  ]

  it("takes the highest step a product reaches, each product by itself", () => {
    expect(run(tieredPrice, { tiers }, line(1, 1, 1000), line(2, 1, 1000))).toEqual({})
    expect(run(tieredPrice, { tiers }, line(1, 2, 1000), line(2, 5, 100))).toEqual({
      p1: 200,
      p2: 100,
    })
    // two sizes of one shirt count together
    expect(run(tieredPrice, { tiers }, line(1, 1, 1000, "s"), line(1, 1, 1000, "m"))).toEqual({
      s: 100,
      m: 100,
    })
  })

  it("counts a pool together, without the products taken out", () => {
    const args = { tiers, per: "all", productIds: [1, 2, 3], exceptProductIds: [3] }
    expect(run(tieredPrice, args, line(1, 1, 1000), line(2, 1, 500), line(3, 9, 100))).toEqual({
      p1: 100,
      p2: 50,
    })
  })

  it("sells full packs at their price and the rest at its own", () => {
    const pack = { tiers: [{ quantity: 3, price: 2500 }] }
    expect(run(tieredPrice, pack, line(1, 3, 1000))).toEqual({ p1: 500 })
    expect(run(tieredPrice, pack, line(1, 7, 1000))).toEqual({ p1: 1000 })
    // a pack that costs more than its units takes nothing off
    expect(run(tieredPrice, pack, line(1, 3, 500))).toEqual({})
  })

  it("gives the cheapest units of every pack for free", () => {
    const args = { per: "all", tiers: [{ quantity: 3, free: 1 }] }
    expect(run(tieredPrice, args, line(1, 2, 1000), line(2, 1, 300))).toEqual({ p2: 300 })
    expect(run(tieredPrice, args, line(1, 5, 1000), line(2, 1, 300))).toEqual({
      p2: 300,
      p1: 1000,
    })
  })
})

describe("productSet", () => {
  const set = { setProductIds: [1, 2], setQuantities: [1, 2] }

  it("takes the discount off full sets only", () => {
    const args = { ...set, bp: 1000 }
    expect(run(productSet, args, line(1, 1, 1000), line(2, 1, 500))).toEqual({})
    expect(run(productSet, args, line(1, 2, 1000), line(2, 3, 500))).toEqual({ p1: 100, p2: 100 })
  })

  it("sells a set at its price, to the last cent", () => {
    const parts = run(productSet, { ...set, price: 1000 }, line(1, 1, 999), line(2, 2, 335))
    expect((parts.p1 ?? 0) + (parts.p2 ?? 0)).toBe(999 + 670 - 1000)
    expect(run(productSet, { ...set, amount: 9000 }, line(1, 1, 1000), line(2, 2, 500))).toEqual({
      p1: 1000,
      p2: 1000,
    })
  })
})
