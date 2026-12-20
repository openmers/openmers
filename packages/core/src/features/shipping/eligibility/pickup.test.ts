import { describe, expect, it } from "vitest"
import type { ShipLine } from "../types"
import { pickupEligible } from "./pickup"

const line = (variantId: number, quantity: number, physical = true): ShipLine => ({
  variantId,
  quantity,
  physical,
  weight: null,
  length: null,
  width: null,
  height: null,
})

// Warehouse 5 holds 3 of variant 1 and nothing else.
const stockAt = (locationId: number, variantId: number) =>
  locationId === 5 && variantId === 1 ? 3 : 0

describe("pickupEligible", () => {
  it("accepts a method without a pickup location", () => {
    expect(pickupEligible({ pickupLocationId: null }, [line(2, 9)], stockAt)).toBe(true)
  })

  it("sums quantities of the same variant", () => {
    expect(pickupEligible({ pickupLocationId: 5 }, [line(1, 2), line(1, 1)], stockAt)).toBe(true)
    expect(pickupEligible({ pickupLocationId: 5 }, [line(1, 2), line(1, 2)], stockAt)).toBe(false)
  })

  it("ignores non-physical lines", () => {
    expect(pickupEligible({ pickupLocationId: 5 }, [line(1, 3), line(2, 4, false)], stockAt)).toBe(
      true,
    )
  })

  it("fails when stock is short by one", () => {
    expect(pickupEligible({ pickupLocationId: 5 }, [line(1, 4)], stockAt)).toBe(false)
  })

  it("reads packs from the base variant, summing every line on the same base", () => {
    const pack = { ...line(7, 1), baseVariantId: 1, unitFactor: 2 }
    expect(pickupEligible({ pickupLocationId: 5 }, [pack, line(1, 1)], stockAt)).toBe(true)
    expect(pickupEligible({ pickupLocationId: 5 }, [pack, line(1, 2)], stockAt)).toBe(false)
  })

  it("accepts untracked variants without stock rows", () => {
    const untracked = { ...line(9, 50), trackInventory: false }
    expect(pickupEligible({ pickupLocationId: 5 }, [untracked], stockAt)).toBe(true)
  })
})
