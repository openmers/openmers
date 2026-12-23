import { describe, expect, it } from "vitest"
import { withinLimits } from "./limits"

const method = (checkerArgs: Record<string, unknown>) => ({ checkerCode: "limits", checkerArgs })
const at = (postalCode?: string) => ({ country: "TR", postalCode })

describe("withinLimits", () => {
  it("matches whole codes and beginnings, whatever the spacing and case", () => {
    const local = method({ postalCodes: ["341*", "SW1A 1AA"] })
    expect(withinLimits(local, at("34122"), 0)).toBe(true)
    expect(withinLimits(local, at("sw1a1aa"), 0)).toBe(true)
    expect(withinLimits(local, at("06100"), 0)).toBe(false)
    expect(withinLimits(local, at(), 0)).toBe(false)
    expect(withinLimits(local, null, 0)).toBe(false)
  })

  it("asks for the least amount", () => {
    expect(withinLimits(method({ minOrder: 500 }), null, 499)).toBe(false)
    expect(withinLimits(method({ minOrder: 500 }), null, 500)).toBe(true)
  })

  it("lets a method without limits through and keeps an unknown checker out", () => {
    expect(withinLimits({ checkerCode: null, checkerArgs: null }, null, 0)).toBe(true)
    expect(withinLimits({ checkerCode: "an-app", checkerArgs: null }, null, 0)).toBe(false)
  })
})
