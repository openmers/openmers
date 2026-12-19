import { describe, expect, it } from "vitest"
import type { Zone } from "../../tax/types"
import { zoneEligible } from "./zone"

const zones: Zone[] = [
  { id: 1, publicId: "zon_tr", name: "Turkey", members: [{ country: "TR", region: null }] },
  { id: 2, publicId: "zon_de", name: "Germany", members: [{ country: "DE", region: null }] },
]

describe("zoneEligible", () => {
  it("accepts a method without a zone everywhere", () => {
    expect(zoneEligible({ zoneId: null }, null, zones)).toBe(true)
    expect(zoneEligible({ zoneId: null }, { country: "US" }, zones)).toBe(true)
  })

  it("matches the address against the method zone", () => {
    expect(zoneEligible({ zoneId: 1 }, { country: "tr" }, zones)).toBe(true)
    expect(zoneEligible({ zoneId: 1 }, { country: "DE" }, zones)).toBe(false)
    expect(zoneEligible({ zoneId: 9 }, { country: "TR" }, zones)).toBe(false)
  })

  it("without an address only matches the fallback zone id", () => {
    expect(zoneEligible({ zoneId: 1 }, null, zones, 1)).toBe(true)
    expect(zoneEligible({ zoneId: 2 }, null, zones, 1)).toBe(false)
    expect(zoneEligible({ zoneId: 1 }, null, zones)).toBe(false)
  })
})
