import { describe, expect, it } from "vitest"
import { requestTimezone } from "./requestHost"
import { formatShopDate } from "./shopDate"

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

describe("formatShopDate", () => {
  it("uses the shop's time zone inside a page request", () => {
    const lateEvening = Date.UTC(2026, 11, 21, 22, 30)
    const format = () => formatShopDate("en-US", { dateStyle: "medium" }, lateEvening)
    expect(format()).toBe("Dec 21, 2026")
    expect(requestTimezone.run("Europe/Istanbul", format)).toBe("Dec 22, 2026")
  })

  it("formats the timestamp in UTC", () => {
    const out = formatShopDate("en-US", fullUtc, timestamp)
    expect(out).toContain("23:30")
    expect(out).toContain("UTC")
    expect(out).toBe(
      new Intl.DateTimeFormat("en-US", { ...fullUtc, timeZone: "UTC" }).format(timestamp),
    )
  })

  it("falls back to en-US for an invalid locale", () => {
    const expected = formatShopDate("en-US", fullUtc, timestamp)
    expect(formatShopDate("not a locale!!", fullUtc, timestamp)).toBe(expected)
  })
})
