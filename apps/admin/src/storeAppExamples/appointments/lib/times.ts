import type { AppStore } from "@openmers/app"
import type { Service } from "./records"

// Times are the shop's own clock, written "2026-12-24 09:00": they sort and compare as text.
const DAYS_AHEAD = 14

/** The shop's clock now. */
export async function clock(store: AppStore): Promise<string> {
  const { timeZone } = await store("shop")
  return new Date().toLocaleString("sv-SE", { timeZone }).slice(0, 16)
}

/** A date some days later; counted in UTC, so a change of the clocks does not matter. */
export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const text = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`

/** Every start time a service offers from `now` on, taken or not. */
export function offered(
  { hours, closed, minutes }: Pick<Service, "hours" | "closed" | "minutes">,
  now: string,
): string[] {
  const today = now.slice(0, 10)
  const starts: string[] = []
  for (let day = 0; day < DAYS_AHEAD; day += 1) {
    const date = addDays(today, day)
    const open = hours[new Date(`${date}T00:00:00Z`).getUTCDay()]
    if (!open || closed.includes(date)) continue
    const end = minutesOf(open[1])
    for (let at = minutesOf(open[0]); at + minutes <= end; at += minutes) {
      const start = `${date} ${text(at)}`
      if (start > now) starts.push(start)
    }
  }
  return starts
}

/** What the checkout field holds: "2026-12-24 09:00 #K7QF2X". */
export const slotValue = (start: string, code: string): string => `${start} #${code}`

export function readValue(value: unknown): { start: string; code: string } | null {
  const [, start, code] =
    /^(\d{4}-\d\d-\d\d \d\d:\d\d) #([A-Z0-9]{6})$/.exec(typeof value === "string" ? value : "") ??
    []
  return start && code ? { start, code } : null
}
