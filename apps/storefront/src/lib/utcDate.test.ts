import { describe, expect, it } from "vitest"
import { formatUtcDate } from "./utcDate"

const timestamp = Date.UTC(2026, 0, 15, 23, 30)

const fullUtc = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
} as const

describe("formatUtcDate", () => {
  it("formats the timestamp in UTC", () => {
    const out = formatUtcDate("en-US", fullUtc, timestamp)
    expect(out).toContain("23:30")
    expect(out).toContain("UTC")
    expect(out).toBe(
      new Intl.DateTimeFormat("en-US", { ...fullUtc, timeZone: "UTC" }).format(timestamp),
    )
  })

  it("falls back to en-US for an invalid locale", () => {
    const expected = formatUtcDate("en-US", fullUtc, timestamp)
    expect(formatUtcDate("not a locale!!", fullUtc, timestamp)).toBe(expected)
  })
})
