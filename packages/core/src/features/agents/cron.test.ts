import { describe, expect, it } from "vitest"
import { matchesCron, utcMinuteKey } from "./cron"

// 2026-01-05 is a Monday.
const at = (utc: string) => Date.parse(utc)

describe("matchesCron", () => {
  it("matches wildcards, numbers and lists", () => {
    expect(matchesCron("* * * * *", at("2026-01-05T10:30:00Z"))).toBe(true)
    expect(matchesCron("30 10 * * *", at("2026-01-05T10:30:00Z"))).toBe(true)
    expect(matchesCron("30 10 * * *", at("2026-01-05T10:31:00Z"))).toBe(false)
    expect(matchesCron("15,30,45 * * * *", at("2026-01-05T10:30:00Z"))).toBe(true)
    expect(matchesCron("15,45 * * * *", at("2026-01-05T10:30:00Z"))).toBe(false)
  })

  it("matches ranges and steps", () => {
    expect(matchesCron("*/15 * * * *", at("2026-01-05T10:30:00Z"))).toBe(true)
    expect(matchesCron("*/15 * * * *", at("2026-01-05T10:31:00Z"))).toBe(false)
    expect(matchesCron("0 9-17 * * *", at("2026-01-05T10:00:00Z"))).toBe(true)
    expect(matchesCron("0 9-17 * * *", at("2026-01-05T18:00:00Z"))).toBe(false)
    expect(matchesCron("0 8 * * 1", at("2026-01-05T08:00:00Z"))).toBe(true)
    expect(matchesCron("0 8 * * 1", at("2026-01-06T08:00:00Z"))).toBe(false)
  })

  it("rejects invalid expressions", () => {
    expect(matchesCron("bad", at("2026-01-05T10:30:00Z"))).toBe(false)
    expect(matchesCron("60 * * * *", at("2026-01-05T10:30:00Z"))).toBe(false)
    expect(matchesCron("* * * *", at("2026-01-05T10:30:00Z"))).toBe(false)
  })

  it("formats the UTC minute key", () => {
    expect(utcMinuteKey(at("2026-01-05T10:30:59Z"))).toBe("2026-01-05T10:30")
  })
})
