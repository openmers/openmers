import { afterEach, describe, expect, it, vi } from "vitest"
import { parseSnapshotAllocation } from "./cancelOrder"

afterEach(() => vi.restoreAllMocks())

describe("parseSnapshotAllocation", () => {
  it("returns the allocation array without warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const line = { variantId: 1, locationId: 2, quantity: 3 }
    expect(parseSnapshotAllocation(JSON.stringify({ allocation: [line] }))).toEqual([line])
    expect(warn).not.toHaveBeenCalled()
  })

  it("warns without the raw payload on malformed JSON", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(parseSnapshotAllocation('{"allocation":secret')).toEqual([])
    expect(warn).toHaveBeenCalledOnce()
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/^\[orders\.cancel\] /)
    expect(String(warn.mock.calls[0]?.[0])).not.toContain("secret")
  })

  it.each([
    ["missing", "{}"],
    ["non-array", '{"allocation":{"variantId":1}}'],
    ["null snapshot", "null"],
  ])("warns when the allocation is %s", (_, snapshot) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(parseSnapshotAllocation(snapshot)).toEqual([])
    expect(warn).toHaveBeenCalledWith(
      "[orders.cancel] reservation snapshot has no allocation array",
    )
  })
})
