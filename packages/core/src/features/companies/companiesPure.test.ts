import { describe, expect, it } from "vitest"
import { can } from "./can"
import { applyRepDiscount } from "./onBehalf/applyRepDiscount"
import { validateTaxIdFormat } from "./validateTaxIdFormat"

describe("companies", () => {
  it("can", () => {
    expect(can("buyer", "order")).toBe(true)
    expect(can("viewer", "order")).toBe(false)
    expect(can("approver", "manage_members")).toBe(false)
  })
  it("validateTaxIdFormat TR", () => {
    expect(validateTaxIdFormat("TR", "1234567891")).toBe(false)
    expect(validateTaxIdFormat("TR", "10000000146")).toBe(true) // known-valid TCKN
    expect(validateTaxIdFormat("TR", "1111111114")).toBe(true) // known-valid VKN
    expect(validateTaxIdFormat("TR", "abc")).toBe(false)
    expect(validateTaxIdFormat("DE", "DE123456789")).toBe(true)
  })
  it("applyRepDiscount caps by percent", () => {
    expect(applyRepDiscount(10000, 1000, 10)).toEqual({ ok: true, amount: 1000 })
    expect(applyRepDiscount(10000, 1001, 10)).toEqual({ ok: false, maxAmount: 1000 })
    expect(applyRepDiscount(999, 99, 10)).toEqual({ ok: true, amount: 99 })
    expect(applyRepDiscount(10000, 0, 10)).toEqual({ ok: true, amount: 0 })
  })
  it("applyRepDiscount rejects non-integer and negative inputs", () => {
    for (const amount of [Number.NaN, 0.5, -1])
      expect(applyRepDiscount(10000, amount, 10)).toEqual({ ok: false, maxAmount: 1000 })
    const bad: [number, number][] = [
      [Number.NaN, 10],
      [10000.5, 10],
      [-10000, 10],
      [10000, Number.NaN],
      [10000, 0.5],
      [10000, -10],
    ]
    for (const [subtotal, percent] of bad)
      expect(applyRepDiscount(subtotal, 0, percent)).toEqual({ ok: false, maxAmount: 0 })
    expect(applyRepDiscount(Number.MAX_SAFE_INTEGER, 1, 100)).toEqual({ ok: true, amount: 1 })
  })
})
