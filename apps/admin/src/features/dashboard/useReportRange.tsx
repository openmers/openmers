import { useQuery } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import { meQuery } from "../../lib/session"
import { RangeSelector } from "./RangeSelector"
import {
  type DayRange,
  dayInTimeZone,
  type RangePreset,
  rangeForPreset,
  shiftDay,
} from "./reportMath"

/** The days a report covers, in the shop's own time zone, with the control that picks them. */
export function useReportRange(initial: RangePreset = "last7"): {
  range: DayRange
  today: string
  selector: ReactNode
} {
  const { data: me } = useQuery(meQuery())
  const [preset, setPreset] = useState<RangePreset>(initial)
  const [custom, setCustom] = useState<DayRange>({ from: "", to: "" })
  const today = dayInTimeZone(Date.now(), me?.timezone ?? "UTC")
  const range = rangeForPreset(preset, today, {
    from: custom.from || shiftDay(today, -6),
    to: custom.to || today,
  })
  const selector = (
    <RangeSelector
      preset={preset}
      onPreset={setPreset}
      custom={custom}
      onCustom={setCustom}
      today={today}
    />
  )
  return { range, today, selector }
}
