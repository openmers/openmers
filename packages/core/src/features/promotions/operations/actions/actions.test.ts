import { describe, expect, it } from "vitest"
import type { ActionState, PromoLine } from "../../types"
import { lineAmount } from "./lineAmount"
import { linePercent } from "./linePercent"
import { orderAmount } from "./orderAmount"
import { shippingPercent } from "./shippingPercent"

const line = (key: string, amount: number, over: Partial<PromoLine> = {}): PromoLine => ({
  key,
  variantId: 10,
  productId: 1,
  quantity: 1,
  amount,
  priceType: "base",
  ...over,
})

const state = (lines: PromoLine[], shipping = 0): ActionState => ({
  lines: lines.map((l) => ({ line: l, remaining: l.amount })),
  shipping,
})

describe("linePercent", () => {
  it("rejects 0% and anything above 100%", () => {
    expect(linePercent.args.safeParse({ bp: 0 }).success).toBe(false)
    expect(linePercent.args.safeParse({ bp: 10_001 }).success).toBe(false)
  })

  it("takes the whole remainder at 100%", () => {
    expect(linePercent.run({ bp: 10_000 }, state([line("a", 999)]))).toEqual([
      { target: "line", lineKey: "a", amount: 999 },
    ])
  })

  it("rounds half up to the nearest minor unit", () => {
    // 1% of 150 = 1.5 → 2; 1% of 149 = 1.49 → 1
    const out = linePercent.run({ bp: 100 }, state([line("a", 150), line("b", 149)]))
    expect(out.map((d) => d.amount)).toEqual([2, 1])
  })

  it("only discounts lines matching the filter", () => {
    const out = linePercent.run(
      { bp: 5_000, productIds: [2] },
      state([line("a", 100), line("b", 100, { productId: 2 })]),
    )
    expect(out).toEqual([{ target: "line", lineKey: "b", amount: 50 }])
  })
})

describe("lineAmount", () => {
  it("rejects a zero amount", () => {
    expect(lineAmount.args.safeParse({ amount: 0 }).success).toBe(false)
  })

  it("multiplies the per-unit amount by quantity", () => {
    const out = lineAmount.run({ amount: 30 }, state([line("a", 500, { quantity: 3 })]))
    expect(out).toEqual([{ target: "line", lineKey: "a", amount: 90 }])
  })

  it("clips an amount greater than the line to its remainder", () => {
    const out = lineAmount.run({ amount: 1_000 }, state([line("a", 250, { quantity: 2 })]))
    expect(out).toEqual([{ target: "line", lineKey: "a", amount: 250 }])
  })
})

describe("orderAmount", () => {
  it("rejects a zero amount", () => {
    expect(orderAmount.args.safeParse({ amount: 0 }).success).toBe(false)
  })

  it("splits proportionally and keeps the total with the remainder cent", () => {
    const [discount] = orderAmount.run({ amount: 100 }, state([line("a", 100), line("b", 200)]))
    expect(discount).toEqual({
      target: "order",
      amount: 100,
      // 33.33 / 66.67: the leftover cent goes to the larger fraction (b)
      allocation: [
        { lineKey: "a", amount: 33 },
        { lineKey: "b", amount: 67 },
      ],
    })
  })

  it("clips an amount greater than the order to the total remainder", () => {
    const [discount] = orderAmount.run({ amount: 10_000 }, state([line("a", 40), line("b", 60)]))
    expect(discount?.amount).toBe(100)
    expect(discount).toMatchObject({
      allocation: [
        { lineKey: "a", amount: 40 },
        { lineKey: "b", amount: 60 },
      ],
    })
  })
})

describe("shippingPercent", () => {
  it("rejects 0% and anything above 100%", () => {
    expect(shippingPercent.args.safeParse({ bp: 0 }).success).toBe(false)
    expect(shippingPercent.args.safeParse({ bp: 10_001 }).success).toBe(false)
  })

  it("makes shipping free at 100%", () => {
    expect(shippingPercent.run({ bp: 10_000 }, state([], 1_234))).toEqual([
      { target: "shipping", amount: 1_234 },
    ])
  })

  it("rounds half up and is zero when shipping is already free", () => {
    // 50% of 5 = 2.5 → 3
    expect(shippingPercent.run({ bp: 5_000 }, state([], 5))[0]?.amount).toBe(3)
    expect(shippingPercent.run({ bp: 5_000 }, state([], 0))[0]?.amount).toBe(0)
  })
})
