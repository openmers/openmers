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
