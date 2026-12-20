import { describe, expect, it } from "vitest"
import { parseSignedMinorUnits } from "../customers/CustomerCredit"
import { returnQuantity } from "../orders/StartReturnDialog"
import { parseAgentLimit } from "./AgentUsagePage"

describe("parseAgentLimit", () => {
  it("accepts an empty draft only as invalid, never as unlimited zero", () => {
    expect(parseAgentLimit("")).toBeNull()
    expect(parseAgentLimit("   ")).toBeNull()
  })

  it("accepts non-negative integers", () => {
    expect(parseAgentLimit("0")).toBe(0)
    expect(parseAgentLimit("100")).toBe(100)
    expect(parseAgentLimit("-1")).toBeNull()
    expect(parseAgentLimit("1.5")).toBeNull()
  })
})

describe("parseSignedMinorUnits", () => {
  it("keeps the existing valid inputs and sign", () => {
    expect(parseSignedMinorUnits("12.50", "USD")).toBe(1250)
    expect(parseSignedMinorUnits("-5", "USD")).toBe(-500)
    expect(parseSignedMinorUnits("500", "JPY")).toBe(500)
  })

  it("rejects excess decimals instead of rounding", () => {
    expect(parseSignedMinorUnits("1.999", "USD")).toBeNaN()
    expect(parseSignedMinorUnits("10.5", "JPY")).toBeNaN()
    expect(parseSignedMinorUnits("1.005", "USD")).toBeNaN()
    expect(parseSignedMinorUnits("-1.999", "USD")).toBeNaN()
  })
})

describe("returnQuantity", () => {
  it("keeps a default of 1 when untouched and rejects empty/zero/over values", () => {
    expect(returnQuantity(undefined, 2)).toBe(1)
    expect(returnQuantity(2, 2)).toBe(2)
    expect(returnQuantity(0, 2)).toBeNull()
    expect(returnQuantity(-1, 2)).toBeNull()
    expect(returnQuantity(3, 2)).toBeNull()
    expect(returnQuantity(1.5, 2)).toBeNull()
  })
})
