import { describe, expect, it } from "vitest"
import { type Day, rangeInput } from "./OrderDateRange"

const HOUR = 3_600_000
const day = (year: number, month: number, date: number) => ({ year, month, day: date }) as Day

describe("rangeInput", () => {
  it("cuts the range on the channel time zone, not the browser's", () => {
    const range = rangeInput({ from: day(2026, 1, 2), to: day(2026, 1, 2) }, "Europe/Istanbul")
    // UTC+3: local midnight is 21:00 UTC the previous day.
    expect(range.from).toBe(Date.UTC(2026, 0, 1, 21))
    expect(range.to).toBe(Date.UTC(2026, 0, 2, 21))
  })

  it("is 23 hours on spring-forward and 25 hours on fall-back", () => {
    const spring = rangeInput({ from: day(2026, 3, 29), to: day(2026, 3, 29) }, "Europe/Berlin")
    expect((spring.to ?? 0) - (spring.from ?? 0)).toBe(23 * HOUR)
    const fall = rangeInput({ from: day(2026, 10, 25), to: day(2026, 10, 25) }, "Europe/Berlin")
    expect((fall.to ?? 0) - (fall.from ?? 0)).toBe(25 * HOUR)
  })

  it("keeps the exclusive end at the next local midnight across a DST shift", () => {
    const range = rangeInput({ from: day(2026, 3, 28), to: day(2026, 3, 29) }, "Europe/Berlin")
    expect(range.from).toBe(Date.UTC(2026, 2, 27, 23))
    expect(range.to).toBe(Date.UTC(2026, 2, 29, 22))
  })

  it("falls back to UTC for an unknown zone", () => {
    const range = rangeInput({ from: day(2026, 1, 2), to: day(2026, 1, 3) }, "Not/AZone")
    expect(range.from).toBe(Date.UTC(2026, 0, 2))
    expect(range.to).toBe(Date.UTC(2026, 0, 4))
  })
})

it("ignores a half-typed year", () => {
  const day = { year: 202, month: 12, day: 13 } as Day
  expect(rangeInput({ from: day, to: day }, "UTC")).toEqual({ from: undefined, to: undefined })
})
