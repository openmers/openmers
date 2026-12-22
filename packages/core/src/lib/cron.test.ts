import { expect, it } from "vitest"
import { isValidCron, wallClock } from "./cron"

it("checks all five fields", () => {
  expect(isValidCron("0 9 * * 1-5")).toBe(true)
  for (const bad of ["", "0 9 * *", "0 9 * * * *", "61 9 * * *"])
    expect(isValidCron(bad)).toBe(false)
})

it("reads an instant on the wall clock of a zone, summer time included", () => {
  const read = (iso: string, zone: string) =>
    new Date(wallClock(Date.parse(iso), zone)).toISOString().slice(0, 16)
  expect(read("2026-12-23T22:30:00Z", "Europe/Istanbul")).toBe("2026-12-24T01:30")
  expect(read("2026-07-01T09:00:00Z", "Europe/Berlin")).toBe("2026-07-01T11:00")
  expect(read("2026-07-01T00:00:00Z", "UTC")).toBe("2026-07-01T00:00")
  expect(read("2026-07-01T09:00:00Z", "Not/AZone")).toBe("2026-07-01T09:00")
})
