import { describe, expect, it } from "vitest"
import { restockUnits } from "./receiveReturn"

describe("restockUnits", () => {
  it("mirrors the order line ratio", () => {
    expect(restockUnits(1, 2, 12)).toBe(6)
    expect(restockUnits(2, 2, 2)).toBe(2)
  })

  it("skips lines with no sane ordered quantity or unit count", () => {
    expect(restockUnits(1, 0, 6)).toBeNull()
    expect(restockUnits(0, 0, 0)).toBeNull()
    expect(restockUnits(1, Number.NaN, 6)).toBeNull()
    expect(restockUnits(1, -1, 6)).toBeNull()
    expect(restockUnits(1, 2, Number.NaN)).toBeNull()
    expect(restockUnits(0, 2, 6)).toBeNull()
    expect(restockUnits(1, Number.MIN_VALUE, Number.MAX_SAFE_INTEGER)).toBeNull()
  })
})
