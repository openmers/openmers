import { z } from "zod"
import { channelDay } from "../../../lib/channelDay"

const days = z.number().int().min(0).max(120)

export const estimatesSchema = z.object({
  enabled: z.boolean(),
  /** Working days until a parcel leaves. */
  handlingDays: days,
  /** Orders after this hour of the shop's day (1-24) count as the next day's. */
  cutoffHour: z.number().int().min(1).max(24),
  /** 1 = Monday to 7 = Sunday; parcels leave and arrive on these. */
  workDays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  /** Shipping method public id to its shortest and longest time on the way, in working days. */
  transit: z.record(
    z.string().min(1).max(64),
    z
      .object({ min: days, max: days })
      .refine(({ min, max }) => min <= max, { message: "min is above max" }),
  ),
})

export type DeliveryEstimates = z.infer<typeof estimatesSchema>

export const NO_ESTIMATES: DeliveryEstimates = {
  enabled: false,
  handlingDays: 1,
  cutoffHour: 24,
  workDays: [1, 2, 3, 4, 5],
  transit: {},
}

const DAY = 86_400_000

/** 1 = Monday to 7 = Sunday, of a date held as UTC midnight. */
const weekday = (day: number) => new Date(day).getUTCDay() || 7

function hourIn(now: number, timeZone: string): number {
  const options = { hour: "numeric", hourCycle: "h23" } as const
  try {
    return Number(new Intl.DateTimeFormat("en", { ...options, timeZone }).format(now))
  } catch {
    return new Date(now).getUTCHours()
  }
}

/** The first and last day a parcel ordered now arrives, as calendar dates of the shop; `null` = unknown. */
export function deliveryWindow(
  estimates: DeliveryEstimates,
  methodId: string,
  now: number,
  timeZone: string,
): { from: string; to: string } | null {
  const transit = estimates.transit[methodId]
  if (!estimates.enabled || !transit) return null
  const works = (day: number) => estimates.workDays.includes(weekday(day))
  function after(day: number, count: number): number {
    let at = day
    for (let left = count; left > 0; ) {
      at += DAY
      if (works(at)) left -= 1
    }
    return at
  }
  let start = Date.parse(`${channelDay(now, timeZone)}T00:00:00Z`)
  if (hourIn(now, timeZone) >= estimates.cutoffHour) start += DAY
  while (!works(start)) start += DAY
  const sent = after(start, estimates.handlingDays)
  const date = (day: number) => new Date(day).toISOString().slice(0, 10)
  return { from: date(after(sent, transit.min)), to: date(after(sent, transit.max)) }
}
