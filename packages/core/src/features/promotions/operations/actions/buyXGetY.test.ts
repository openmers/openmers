import { describe, expect, it } from "vitest"
import type { PromoLine } from "../../types"
import { buyXGetY } from "./buyXGetY"

const SHIRT = 1
const SOCKS = 2

const line = (productId: number, quantity: number, unit: number, key = `p${productId}`) => {
  const entry: PromoLine = {
    key,
    productId,
    variantId: productId,
    quantity,
    amount: quantity * unit,
    priceType: "base",
  }
  return { line: entry, remaining: entry.amount }
}

const run = (args: object, ...lines: ReturnType<typeof line>[]) => {
  const parsed = buyXGetY.args.parse({ getQuantity: 1, bp: 10_000, ...args })
  return Object.fromEntries(
    buyXGetY
      .run(parsed, { lines, shipping: 0 })
      .map((d) => [d.target === "line" ? d.lineKey : "", d.amount]),
  )
}

const pair = { buyProductIds: [SHIRT], buyQuantity: 2, getProductIds: [SOCKS] }

describe("buyXGetY", () => {
  it("frees one pair of socks for every two shirts", () => {
    expect(run(pair, line(SHIRT, 1, 1000), line(SOCKS, 3, 200))).toEqual({})
    expect(run(pair, line(SHIRT, 2, 1000), line(SOCKS, 3, 200))).toEqual({ p2: 200 })
    expect(run(pair, line(SHIRT, 5, 1000), line(SOCKS, 3, 200))).toEqual({ p2: 400 })
    expect(run(pair, line(SHIRT, 4, 1000))).toEqual({})
  })

  it("stops at maxUses", () => {
    expect(run({ ...pair, maxUses: 1 }, line(SHIRT, 6, 1000), line(SOCKS, 3, 200))).toEqual({
      p2: 200,
    })
  })

  it("counts a unit once when the same products are bought and got: buy 2 get 1", () => {
    const same = { buyProductIds: [SHIRT], buyQuantity: 2, getProductIds: [SHIRT] }
    expect(run(same, line(SHIRT, 2, 900))).toEqual({})
    expect(run(same, line(SHIRT, 3, 900))).toEqual({ p1: 900 })
    expect(run(same, line(SHIRT, 5, 900))).toEqual({ p1: 900 })
    expect(run(same, line(SHIRT, 6, 900))).toEqual({ p1: 1800 })
  })

  it("gives the cheapest unit of any products", () => {
    expect(run({ buyQuantity: 2 }, line(SHIRT, 2, 1000), line(SOCKS, 1, 200))).toEqual({ p2: 200 })
  })

  it("takes a percentage or an amount off each unit got", () => {
    const lines = [line(SHIRT, 4, 1000), line(SOCKS, 2, 200)] as const
    expect(run({ ...pair, bp: 5000 }, ...lines)).toEqual({ p2: 200 })
    expect(run({ ...pair, bp: undefined, amount: 50 }, ...lines)).toEqual({ p2: 100 })
    expect(run({ ...pair, bp: undefined, amount: 900 }, ...lines)).toEqual({ p2: 400 })
  })

  it("repeats for every amount spent", () => {
    const spend = { buyProductIds: [SHIRT], buyAmount: 1500, getProductIds: [SOCKS] }
    expect(run(spend, line(SHIRT, 1, 1000), line(SOCKS, 2, 200))).toEqual({})
    expect(run(spend, line(SHIRT, 4, 1000), line(SOCKS, 2, 200))).toEqual({ p2: 400 })
  })

  it("works on what earlier discounts left of the line", () => {
    const socks = { ...line(SOCKS, 2, 200), remaining: 300 }
    expect(run(pair, line(SHIRT, 2, 1000), socks)).toEqual({ p2: 150 })
  })

  it("refuses unclear arguments", () => {
    const parse = (args: object) => buyXGetY.args.safeParse({ getQuantity: 1, ...args }).success
    expect(parse({ buyQuantity: 1, bp: 1 })).toBe(true)
    expect(parse({ buyQuantity: 1, buyAmount: 1, bp: 1 })).toBe(false)
    expect(parse({ buyQuantity: 1 })).toBe(false)
    expect(parse({ bp: 1 })).toBe(false)
    // an empty list would mean every product
    expect(parse({ buyQuantity: 1, bp: 1, getProductIds: [] })).toBe(false)
  })
})
