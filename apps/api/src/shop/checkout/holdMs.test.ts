import type { PaymentMethod } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { holdMs } from "./reserve"

const method = (kind: string, args: Record<string, unknown> = {}) =>
  ({ handler: { kind }, args }) as unknown as PaymentMethod

const HOUR = 3_600_000

describe("holdMs", () => {
  it("holds hosted methods for 35 minutes", () => {
    expect(holdMs(method("hosted", { expiresInHours: 2 }))).toBe(35 * 60_000)
  })

  it("holds manual methods for 72 hours without expiresInHours", () => {
    expect(holdMs(method("manual"))).toBe(72 * HOUR)
  })

  it.each([0, -1, "2"])("falls back to 72 hours for expiresInHours %j", (expiresInHours) => {
    expect(holdMs(method("manual", { expiresInHours }))).toBe(72 * HOUR)
  })

  it("uses expiresInHours when it is a positive number", () => {
    expect(holdMs(method("manual", { expiresInHours: 2 }))).toBe(7_200_000)
  })
})
