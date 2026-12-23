import { describe, expect, it } from "vitest"
import type { CompiledPromotion } from "../../promotions"
import { CartError } from "../types"
import { calculate } from "./calculate"
import { config, data, ENGRAVING, line, tenPercent } from "./calculate.fixtures"

describe("calculate", () => {
  it("totals are the sum of lines (and the shipping line); net + tax = gross", () => {
    const t = calculate(data([line(1, { quantity: 2 }), line(2, { quantity: 3 })]), config())
    expect(t.lines.map((l) => l.amount)).toEqual([10_000, 9999])
    expect(t.shipping).toMatchObject({ methodId: 7, amount: 500, tax: 95, gross: 595 })
    const sum = (k: "net" | "tax" | "gross") =>
      t.lines.reduce((n, l) => n + l[k], 0) + t.shipping[k]
    expect([t.net, t.tax, t.gross]).toEqual([sum("net"), sum("tax"), sum("gross")])
    expect(t.net + t.tax).toBe(t.gross)
    expect(t.subtotal).toBe(19_999)
  })

  it("surcharge is added to list price, promotion applies to the total, tax at the line rate", () => {
    const engraved = line(1, { personalization: { engraving: "Ada" }, lineKey: "a".repeat(32) })
    const t = calculate(data([engraved]), config([tenPercent(100)]))
    const l = t.lines[0]
    expect(l).toMatchObject({
      baseUnitPrice: 5000,
      surcharge: 1000,
      unitPrice: 6000,
      discount: 600,
    })
    expect(l).toMatchObject({ net: 5400, tax: 1026, gross: 6426 })
    expect(t.shipping).toMatchObject({ amount: 500, discount: 100, net: 400 })
    expect(t.discount).toBe(700)
    expect(t.promotions).toEqual([{ promotionId: 1, effective: true, discount: 700 }])
  })

  it("multi-currency surcharge: EUR price + EUR surcharge; currency without surcharge is unpriced", () => {
    const engraved = line(1, { personalization: { engraving: "Ada" } })
    const eur = calculate(data([engraved], "EUR"), config())
    expect(eur.lines[0]).toMatchObject({ baseUnitPrice: 4500, surcharge: 900, unitPrice: 5400 })

    const noEur = {
      ...ENGRAVING,
      surcharge: [{ when: "engraving", amount: 1000, currency: "USD" }],
    }
    const t = calculate(data([{ ...engraved, productPersonalization: noEur }], "EUR"), config())
    expect(t.unavailable).toEqual([{ lineId: 1, reason: "NO_PRICE" }])
    expect(t.lines).toEqual([])
  })

  it("ineligible selected method gives shipping 0 and null method; digital cart needs no shipping", () => {
    const d = data([line(1)])
    d.cart.shippingMethodId = 99
    expect(calculate(d, config()).shipping).toMatchObject({ methodId: null, gross: 0 })
    const digital = calculate(data([line(1, { physical: false })]), config())
    expect(digital.shipping).toMatchObject({ needsShipping: false, gross: 0 })
  })

  it("without an address the channel default shipping zone selects the method", () => {
    const cfg = config()
    cfg.shippingMethods = [
      {
        id: 8,
        publicId: "shm_8",
        name: "Zoned",
        zoneId: 1,
        checkerCode: null,
        checkerArgs: null,
        calculatorCode: "flat",
        calculatorArgs: { amount: 700 },
        taxCategoryId: 1,
        pickupLocationId: null,
        channelIds: [1],
      },
    ]
    const d = data([line(1)])
    d.cart.shippingAddress = null
    d.cart.shippingMethodId = 8
    d.defaultShippingZoneId = 1
    expect(calculate(d, cfg).shipping).toMatchObject({
      needsShipping: true,
      methodId: 8,
      amount: 700,
    })
    // no channel default zone: the zoned method stays ineligible
    const noFallback = calculate({ ...d, defaultShippingZoneId: null }, cfg)
    expect(noFallback.shipping).toMatchObject({ methodId: null, amount: 0 })
  })

  it("tells promotions which country the cart ships to", () => {
    const toGermany: CompiledPromotion = {
      ...tenPercent(),
      conditions: [(view) => view.cart.country === "DE"],
    }
    const d = data([line(1)])
    expect(calculate(d, config([toGermany])).discount).toBeGreaterThan(0)
    d.cart.shippingAddress = null
    expect(calculate(d, config([toGermany])).discount).toBe(0)
  })

  it("throws INVALID_INPUT when a line amount leaves the safe integer range", () => {
    const huge = data([line(1, { quantity: Number.MAX_SAFE_INTEGER })])
    try {
      calculate(huge, config())
      throw new Error("expected calculate to throw")
    } catch (error) {
      expect(error).toBeInstanceOf(CartError)
      expect(error).toMatchObject({ code: "INVALID_INPUT", status: 400 })
    }
  })

  it("a fixed-amount promotion is skipped when the cart is not in the channel default currency", () => {
    const fixed: CompiledPromotion = { ...tenPercent(), id: 2, fixedAmount: true }
    const eur = { ...data([line(1)], "EUR"), defaultCurrency: "USD" }
    expect(calculate(eur, config([fixed])).discount).toBe(0)
    expect(calculate(eur, config([tenPercent()])).discount).toBe(450)
    const usd = { ...data([line(1)]), defaultCurrency: "USD" }
    expect(calculate(usd, config([fixed])).discount).toBe(500)
  })
})
