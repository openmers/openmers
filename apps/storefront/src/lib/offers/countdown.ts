import type { OfferCountdown } from "@openmers/contract/offers"

/** Milliseconds left until midnight in a time zone. */
export function untilMidnight(now: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now)
  const of = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  return 86_400_000 - (of("hour") * 3600 + of("minute") * 60 + of("second")) * 1000
}

/** What is left when the page is made; `null` without a countdown, or when it is over. */
export function countdownLeft(
  { kind, until, minutes }: OfferCountdown,
  now: number,
  timeZone: string,
): number | null {
  if (kind === "none") return null
  if (kind === "visitor") return minutes * 60_000
  const left = kind === "day" ? untilMidnight(now, timeZone) : (until ?? 0) - now
  return left > 0 ? left : null
}

/** `2:04:09`, with the days in front when there are any. */
export function clockParts(left: number): { days: number; clock: string } {
  const seconds = Math.max(0, Math.ceil(left / 1000))
  const two = (value: number) => String(value).padStart(2, "0")
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
  return { days: Math.floor(seconds / 86_400), clock: clock.map(two).join(":") }
}
