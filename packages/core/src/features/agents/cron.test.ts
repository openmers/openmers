import { describe, expect, it } from "vitest"
import { matchesCron, utcMinuteKey } from "../../lib/cron"
import { AgentError } from "./types"
import { normalizeAgentCron } from "./validation"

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

  it("accepts 7 as Sunday", () => {
    // 2026-01-04 is a Sunday.
    expect(matchesCron("0 8 * * 7", at("2026-01-04T08:00:00Z"))).toBe(true)
    expect(matchesCron("0 8 * * 5-7", at("2026-01-04T08:00:00Z"))).toBe(true)
    expect(matchesCron("0 8 * * 7", at("2026-01-05T08:00:00Z"))).toBe(false)
    expect(normalizeAgentCron("0 8 * * 7")).toBe("0 8 * * 7")
  })

  it("normalizeAgentCron rejects fields that would never match", () => {
    for (const bad of [
      "99 * * * *",
      "*/0 * * * *",
      "5-1 * * * *",
      "* * 0 * *",
      "* * * * 8",
      "1,,2 * * * *",
    ]) {
      expect(() => normalizeAgentCron(bad)).toThrow(AgentError)
    }
    expect(() => normalizeAgentCron("99 * * * *")).toThrow("invalid cron field: 99")
    expect(normalizeAgentCron("  */15  9-17 * * 1-5 ")).toBe("*/15 9-17 * * 1-5")
  })

  it("formats the UTC minute key", () => {
    expect(utcMinuteKey(at("2026-01-05T10:30:59Z"))).toBe("2026-01-05T10:30")
  })
})
