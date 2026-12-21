import { describe, expect, it } from "vitest"
import type { CompiledPromotion } from "../../promotions"
import type { ShippingMethod } from "../../shipping"
import { calculate } from "./calculate"
import { config, data, line, tenPercent } from "./calculate.fixtures"

function method(
  id: number,
  calculatorCode: string,
  calculatorArgs: Record<string, unknown>,
): ShippingMethod {
  const [base] = config().shippingMethods
  if (!base) throw new Error("fixture has a shipping method")
  return {
    ...base,
    id,
    publicId: `shm_${id}`,
    calculatorCode,
    calculatorArgs,
  }
}

describe("calculate: shipping currency and free-over threshold", () => {
  it("a cart outside the channel default currency is not offered built-in fees", () => {
    const cfg = config()
    const methods: ShippingMethod[] = [
      method(7, "flat", { amount: 500 }),
      method(8, "freeOver", { threshold: 1000, amount: 500 }),
      method(9, "weightTier", { tiers: [{ upTo: null, amount: 300 }] }),
      method(10, "flat", { amount: 0 }),
    ]
    cfg.shippingMethods = methods
    const eur = { ...data([line(1)], "EUR"), defaultCurrency: "USD" }
    const t = calculate(eur, cfg)
    expect(t.shipping.options.map((o) => o.methodId)).toEqual([10])
    // the selected paid method is gone: no method, fee 0, checkout rejects
    expect(t.shipping).toMatchObject({ needsShipping: true, methodId: null, gross: 0 })

    cfg.shippingMethods = methods.slice(0, 3)
    expect(calculate(eur, cfg).shipping).toMatchObject({ options: [], methodId: null, gross: 0 })

    const usd = { ...data([line(1)]), defaultCurrency: "USD" }
    expect(calculate(usd, { ...cfg, shippingMethods: methods }).shipping.options).toHaveLength(4)
    // unknown default currency keeps the previous behaviour
    expect(calculate(data([line(1)], "EUR"), cfg).shipping.methodId).toBe(7)
  })

  it("charges the fee set for the cart's currency, in the default currency too", () => {
    const cfg = config()
    const tiers = [{ upTo: null, amount: 300 }]
    cfg.shippingMethods = [
      method(7, "flat", { amount: 500, currencies: { EUR: { amount: 450 } } }),
      method(8, "freeOver", {
        threshold: 1,
        amount: 500,
        currencies: { EUR: { threshold: 10_000_000, amount: 90 } },
      }),
      method(9, "weightTier", { tiers, currencies: { GBP: { tiers } } }),
    ]
    const options = (currency: string, defaultCurrency: string) =>
      calculate({ ...data([line(1)], currency), defaultCurrency }, cfg).shipping.options.map(
        (o) => [o.methodId, o.amount],
      )
    expect(options("EUR", "USD")).toEqual([
      [8, 90],
      [7, 450],
    ])
    expect(options("EUR", "EUR")).toContainEqual([7, 450])
  })

  it("threshold and final lines come from the same promotion outcome", () => {
    const halfShipping: CompiledPromotion = {
      ...tenPercent(),
      id: 2,
      priority: 10,
      stackable: false,
      actions: [(s) => [{ target: "shipping", amount: Math.round(s.shipping / 2) }]],
    }
    const cfg = config([halfShipping, tenPercent()])
    cfg.shippingMethods = [method(7, "freeOver", { threshold: 500, amount: 100 })]
    const d = data([line(1)])
    d.prices = d.prices.map((p) => (p.variantId === 1 ? { ...p, amount: 520 } : p))
    const t = calculate(d, cfg)
    // lines 520 - 10% = 468 < 500: the fee is charged and the line total matches the threshold
    expect(t.lines[0]).toMatchObject({ amount: 520, discount: 52 })
    expect(t.shipping).toMatchObject({ methodId: 7, amount: 100, discount: 0, net: 100 })
    expect(t.discount).toBe(52)
    expect(t.adjustments.every((a) => a.promotionId === 1)).toBe(true)

    // above the threshold either way: free shipping, the shipping promotion gives nothing
    d.prices = d.prices.map((p) => (p.variantId === 1 ? { ...p, amount: 600 } : p))
    const free = calculate(d, cfg)
    expect(free.shipping).toMatchObject({ amount: 0, discount: 0 })
    expect(free.lines[0]?.discount).toBe(60)
  })
})
