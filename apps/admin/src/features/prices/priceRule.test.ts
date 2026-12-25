import { describe, expect, it } from "vitest"
import type { PriceList } from "./priceForm"
import { applyRule, readRule, toRuleValues } from "./priceRule"

const source = { publicId: "pl_main", currency: "USD" } as PriceList
const typed = { ...toRuleValues(null, "pl_main"), rate: "1,4", percent: "5" }

describe("the price rule", () => {
  it("reads what was typed and calculates the example like the server", () => {
    const { rule, problem } = readRule(typed, source, "CAD")
    expect(problem).toBeNull()
    expect(rule).toMatchObject({ rate: 1.4, percent: -5, ending: null, compareAt: true })
    expect(applyRule(rule, 1000, "USD", "CAD")).toBe(1330)
    expect(applyRule({ ...rule, ending: 99 }, 1000, "USD", "CAD")).toBe(1299)
    expect(applyRule({ ...rule, rate: 150, percent: 0 }, 1000, "USD", "JPY")).toBe(1500)
    expect(toRuleValues(rule)).toMatchObject({ percent: "5", direction: "down" })
  })

  it("needs a rate only between two currencies and refuses a decrease of all of it", () => {
    expect(readRule({ ...typed, rate: "" }, source, "CAD").problem).not.toBeNull()
    expect(readRule({ ...typed, rate: "" }, source, "USD").problem).toBeNull()
    expect(readRule({ ...typed, percent: "100" }, source, "CAD").problem).not.toBeNull()
    expect(
      readRule({ ...typed, percent: "100", direction: "up" }, source, "CAD").problem,
    ).toBeNull()
  })

  it("takes the bank's rate until it is switched off or there is none", () => {
    expect(readRule(typed, source, "CAD", 1.37).rule).toMatchObject({ rate: 1.37, autoRate: true })
    expect(readRule({ ...typed, autoRate: false }, source, "CAD", 1.37).rule).toMatchObject({
      rate: 1.4,
    })
    expect(readRule(typed, source, "CAD", null).rule).not.toHaveProperty("autoRate")
    expect(readRule(typed, source, "USD", 1).rule).not.toHaveProperty("autoRate")
  })
})
