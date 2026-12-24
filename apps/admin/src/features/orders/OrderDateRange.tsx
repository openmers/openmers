import { DatePicker, parseDate } from "@openmers/ui"
import type { ComponentProps } from "react"
import { m } from "../../paraglide/messages.js"

export type Day = NonNullable<ComponentProps<typeof DatePicker>["value"]>
export type DayRange = { from?: Day; to?: Day }

/** A day kept as "YYYY-MM-DD" in a saved view; anything unreadable is no day. */
export function storedDay(value: string | undefined): Day | undefined {
  try {
    return value ? parseDate(value) : undefined
  } catch {
    return undefined
  }
}

const CIVIL_PARTS = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
} as const

type Civil = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

function formatter(timeZone: string): Intl.DateTimeFormat {
  const zone = timeZone.trim() === "" ? "UTC" : timeZone
  try {
    return new Intl.DateTimeFormat("en-CA", { ...CIVIL_PARTS, timeZone: zone })
  } catch {
    return new Intl.DateTimeFormat("en-CA", { ...CIVIL_PARTS, timeZone: "UTC" })
  }
}

function civilAt(fmt: Intl.DateTimeFormat, instant: number): Civil {
  const parts = fmt.formatToParts(new Date(Math.floor(instant / 1000) * 1000))
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0")
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  }
}

/** How far the zone's wall clock is ahead of UTC at `instant`, in ms (positive east of UTC). */
function offsetMs(fmt: Intl.DateTimeFormat, instant: number): number {
  const base = Math.floor(instant / 1000) * 1000
  const p = civilAt(fmt, base)
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return wall - base
}

/** Epoch ms of local midnight for one calendar day in the channel time zone. */
function localMidnight(year: number, month: number, day: number, timeZone: string): number {
  const utcMidnight = Date.UTC(year, month - 1, day)
  const fmt = formatter(timeZone)
  let start = utcMidnight
  for (let i = 0; i < 3; i++) {
    const next = utcMidnight - offsetMs(fmt, start)
    if (next === start) break
    start = next
  }
  return start
}

function shift(day: Day, offset: number): { year: number; month: number; day: number } {
  const shifted = new Date(Date.UTC(day.year, day.month - 1, day.day + offset))
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  }
}

/**
 * `from` inclusive at the first day's local start, `to` exclusive at the day after the last day,
 * both cut on the channel time zone so a DST day is 23 or 25 hours.
 */
export function rangeInput(range: DayRange, timeZone: string): { from?: number; to?: number } {
  // A half-typed year (2, 20, 202) is not a filter yet; the API rejects pre-1970 timestamps.
  const from = range.from && range.from.year >= 1970 ? shift(range.from, 0) : undefined
  const to = range.to && range.to.year >= 1970 ? shift(range.to, 1) : undefined
  return {
    from: from ? localMidnight(from.year, from.month, from.day, timeZone) : undefined,
    to: to ? localMidnight(to.year, to.month, to.day, timeZone) : undefined,
  }
}

/** Placed-at day range for the orders list; the parent owns the values and paging reset. */
export function OrderDateRange({
  value,
  onChange,
}: {
  value: DayRange
  onChange: (range: DayRange) => void
}) {
  return (
    <>
      <DatePicker
        aria-label={m.placed_from()}
        value={value.from}
        maxValue={value.to}
        onValueChange={(from) => onChange({ ...value, from })}
        size="small"
        className="w-40"
      />
      <DatePicker
        aria-label={m.placed_to()}
        value={value.to}
        minValue={value.from}
        onValueChange={(to) => onChange({ ...value, to })}
        size="small"
        className="w-40"
      />
    </>
  )
}
