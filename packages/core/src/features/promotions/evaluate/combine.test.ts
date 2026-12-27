import { describe, expect, it } from "vitest"
import { compilePromotions, type PromotionRow } from "../registry/compilePromotions"
import type { DiscountClass, PromoCart } from "../types"
import { applyPromotions } from "./applyPromotions"

const row = (
  id: number,
  actions: PromotionRow["actions"],
  combinesWith: DiscountClass[] | null,
  over: Partial<PromotionRow> = {},
): PromotionRow => ({
  id,
  publicId: `prm_${id}`,
  name: `p${id}`,
  startsAt: null,
  endsAt: null,
  enabled: true,
  priority: 10 - id,
  couponCode: null,
  uniqueCodes: false,
  usageLimit: null,
  perCustomerLimit: null,
  used: 0,
  conditions: [],
  actions,
  stackable: false,
  combinesWith,
  applyToContract: false,
  tags: null,
  version: 0,
  createdAt: 1,
  updatedAt: 1,
  ...over,
})
const product = [{ code: "linePercent", args: { bp: 1000, productIds: [1] } }]
const order = [{ code: "linePercent", args: { bp: 1000 } }]
const free = [{ code: "shippingPercent", args: { bp: 10_000 } }]

function run(rows: PromotionRow[], over: Partial<PromoCart> = {}) {
  const compiled = compilePromotions(
    rows,
    rows.map((r) => ({ promotionId: r.id, channelId: 1 })),
  )
  expect(compiled.invalid).toEqual([])
  const cart: PromoCart = {
    channelId: 1,
    lines: [{ key: "a", variantId: 1, productId: 1, quantity: 1, amount: 1000, priceType: "base" }],
    shipping: 500,
    customerId: null,
    customerGroupIds: [],
    companyId: null,
    couponCodes: [],
    data: {},
    ...over,
  }
  return applyPromotions({ promotions: compiled.byChannel.get(1) ?? [], cart, now: 1 })
    .results.filter((result) => result.effective)
    .map((result) => result.promotionId)
}

describe("which promotions go together", () => {
  it("needs both sides to name the other's kind", () => {
    expect(run([row(1, product, ["shipping"]), row(2, free, ["product"])])).toEqual([1, 2])
    expect(run([row(1, product, ["shipping"]), row(2, free, [])])).toEqual([1])
    expect(run([row(1, product, []), row(2, free, ["product"])])).toEqual([1])
  })

  it("skips only the one that does not fit, not the rest", () => {
    const rows = [
      row(1, product, ["shipping"]),
      row(2, order, ["shipping"]),
      row(3, free, ["product", "order"]),
    ]
    expect(run(rows)).toEqual([1, 3])
  })

  it("keeps the old switch for promotions without a choice", () => {
    expect(run([row(1, product, null, { stackable: true }), row(2, free, null)])).toEqual([1, 2])
    expect(run([row(1, product, null), row(2, free, null)])).toEqual([1])
  })
})

describe("the best of those with the same priority", () => {
  const same = (rows: PromotionRow[]) => rows.map((one) => ({ ...one, priority: 0 }))
  const off = (amount: number) => [{ code: "orderAmount", args: { amount } }]

  it("keeps the one that saves the most, a typed code or not", () => {
    const rows = same([row(1, off(100), []), row(2, off(300), []), row(3, off(200), [])])
    expect(run(rows)).toEqual([2])
    const typed = { couponCodes: ["CODE"] }
    expect(
      run([...rows, row(4, off(250), [], { couponCode: "code", priority: 0 })], typed),
    ).toEqual([2])
    expect(
      run([...rows, row(4, off(400), [], { couponCode: "code", priority: 0 })], typed),
    ).toEqual([4])
  })

  it("prefers two that go together over a bigger one that stands alone", () => {
    const rows = same([
      row(1, off(300), []),
      row(2, off(200), ["order"]),
      row(3, off(150), ["order"]),
    ])
    expect(run(rows)).toEqual([2, 3])
  })

  it("does not give up a discount on products for free shipping", () => {
    expect(run(same([row(1, free, []), row(2, off(100), [])]))).toEqual([2])
  })

  it("leaves the choice to a higher priority", () => {
    expect(run([row(1, off(100), []), row(2, off(300), [])])).toEqual([1])
  })
})

it("counts only the chosen products for a minimum, and takes an amount off once", () => {
  const lines = [
    { key: "a", variantId: 1, productId: 1, quantity: 3, amount: 900, priceType: "base" as const },
    { key: "b", variantId: 2, productId: 2, quantity: 1, amount: 300, priceType: "base" as const },
  ]
  const once = { code: "lineAmount", args: { amount: 100, productIds: [1], oncePerOrder: true } }
  const min = (amount: number) => [{ code: "minAmount", args: { amount, productIds: [1] } }]
  const saved = (conditions: PromotionRow["conditions"]) => {
    const { byChannel } = compilePromotions(
      [row(1, [once], null, { conditions })],
      [{ promotionId: 1, channelId: 1 }],
    )
    const cart = { channelId: 1, lines, shipping: 0, customerId: null, customerGroupIds: [] }
    return applyPromotions({
      promotions: byChannel.get(1) ?? [],
      cart: { ...cart, companyId: null, couponCodes: [], data: {} },
      now: 1,
    }).lineDiscounts
  }
  expect(saved(min(900))).toEqual({ a: 100, b: 0 })
  expect(saved(min(901))).toEqual({ a: 0, b: 0 })
})

describe("who gets it", () => {
  it("named customers only", () => {
    const rows = [
      row(1, product, null, { conditions: [{ code: "customers", args: { customerIds: [7] } }] }),
    ]
    expect(run(rows)).toEqual([])
    expect(run(rows, { customerId: 7 })).toEqual([1])
    expect(run(rows, { customerId: 8 })).toEqual([])
  })

  it("free shipping to some countries, below a fee", () => {
    const limited = [{ code: "shippingPercent", args: { bp: 10_000, maxFee: 600 } }]
    const rows = [
      row(1, limited, null, { conditions: [{ code: "shipsTo", args: { countries: ["TR"] } }] }),
    ]
    expect(run(rows)).toEqual([])
    expect(run(rows, { country: "TR" })).toEqual([1])
    expect(run(rows, { country: "DE" })).toEqual([])
    expect(run(rows, { country: "TR", shipping: 700 })).toEqual([])
    // the limit is an amount of money, so another currency gets nothing
    expect(run(rows, { country: "TR", currency: "EUR", defaultCurrency: "TRY" })).toEqual([])
  })
})
