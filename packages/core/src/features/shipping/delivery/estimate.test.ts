import { describe, expect, it } from "vitest"
import { type DeliveryEstimates, deliveryWindow, NO_ESTIMATES } from "./estimate"

const estimates: DeliveryEstimates = {
  ...NO_ESTIMATES,
  enabled: true,
  cutoffHour: 14,
  transit: { a: { min: 1, max: 3 }, now: { min: 0, max: 0 } },
}
const at = (time: string, over: Partial<DeliveryEstimates> = {}, method = "a") =>
  deliveryWindow({ ...estimates, ...over }, method, Date.parse(time), "Europe/Istanbul")

describe("deliveryWindow", () => {
  it("counts working days only", () => {
    // Wednesday 10:00 in Istanbul: leaves on Thursday, arrives on Friday to Tuesday
    expect(at("2026-12-23T07:00:00Z")).toEqual({ from: "2026-12-25", to: "2026-12-29" })
    // Saturday: counts from Monday
    expect(at("2026-12-26T07:00:00Z")).toEqual({ from: "2026-12-30", to: "2027-01-01" })
    const everyDay = { workDays: [1, 2, 3, 4, 5, 6, 7] }
    expect(at("2026-12-26T07:00:00Z", everyDay)).toEqual({ from: "2026-12-28", to: "2026-12-30" })
  })

  it("moves to the next day after the last hour, in the shop's own time", () => {
    expect(at("2026-12-23T10:59:00Z", { handlingDays: 0 }, "now")?.from).toBe("2026-12-23")
    expect(at("2026-12-23T11:00:00Z", { handlingDays: 0 }, "now")?.from).toBe("2026-12-24")
  })

  it("says nothing when off or for a method without a time", () => {
    expect(at("2026-12-23T07:00:00Z", { enabled: false })).toBeNull()
    expect(at("2026-12-23T07:00:00Z", {}, "b")).toBeNull()
  })
})
