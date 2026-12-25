import {
  DatePicker,
  fromDateValue,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  toDateValue,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { type DayRange, type RangePreset, shiftDay } from "./reportMath"

export const PRESETS: { value: RangePreset; label: string }[] = [
  { value: "today", label: m.today() },
  { value: "yesterday", label: m.yesterday() },
  { value: "last7", label: m.last_7_days() },
  { value: "last30", label: m.last_30_days() },
  { value: "custom", label: m.custom_range() },
]

/** Preset picker plus two date fields for a custom range; the parent owns the selected values. */
export function RangeSelector({
  preset,
  onPreset,
  custom,
  onCustom,
  today,
}: {
  preset: RangePreset
  onPreset: (preset: RangePreset) => void
  custom: DayRange
  onCustom: (range: DayRange) => void
  today: string
}) {
  const from = custom.from || shiftDay(today, -6)
  const to = custom.to || today

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1">
        <Text size="small" className="text-muted-foreground">
          {m.date_range()}
        </Text>
        <Select value={preset} onValueChange={(value) => onPreset(value as RangePreset)}>
          <SelectTrigger aria-label={m.date_range()} className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRESETS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {preset === "custom" ? (
        <>
          <div className="flex flex-col gap-1">
            <Text size="small" className="text-muted-foreground">
              {m.from()}
            </Text>
            <DatePicker
              aria-label={m.from_day()}
              value={toDateValue(from, "day")}
              onValueChange={(value) => {
                const day = fromDateValue(value)?.slice(0, 10)
                if (day) onCustom({ ...custom, from: day })
              }}
              size="small"
              className="w-44"
            />
          </div>
          <div className="flex flex-col gap-1">
            <Text size="small" className="text-muted-foreground">
              {m.to()}
            </Text>
            <DatePicker
              aria-label={m.to_day()}
              value={toDateValue(to, "day")}
              onValueChange={(value) => {
                const day = fromDateValue(value)?.slice(0, 10)
                if (day) onCustom({ ...custom, to: day })
              }}
              size="small"
              className="w-44"
            />
          </div>
        </>
      ) : null}
    </div>
  )
}
