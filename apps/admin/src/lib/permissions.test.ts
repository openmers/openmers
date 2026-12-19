import { describe, expect, it } from "vitest"
import { can, canGlobal } from "./permissions"

describe.each([
  ["can", can],
  ["canGlobal", canGlobal],
])("%s", (_name, check) => {
  it("passes when no permission is required", () => {
    expect(check(undefined)).toBe(true)
    expect(check([], undefined)).toBe(true)
  })

  it("fails without a permission list", () => {
    expect(check(undefined, "orders.read")).toBe(false)
  })

  it("checks membership", () => {
    expect(check(["orders.read"], "orders.write")).toBe(false)
    expect(check(["orders.read"], "orders.read")).toBe(true)
  })
})
