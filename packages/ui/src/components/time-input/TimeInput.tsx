import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"
import { useLocale } from "../../utils/locale"
import { DateSegments } from "../date-segment/DateSegment"
import { type TimeValue, useDateField } from "../date-segment/use-date-field"

type TimeInputProps = {
  value?: TimeValue
  defaultValue?: TimeValue
  onChange?: (value: TimeValue | undefined) => void
  hourCycle?: 12 | 24
  locale?: string
  isDisabled?: boolean
  className?: string
  "aria-label"?: string
}

export function TimeInput({
  value: valueProp,
  defaultValue,
  onChange,
  hourCycle,
  locale: localeProp,
  isDisabled = false,
  className,
  "aria-label": ariaLabel = m.time_input(),
}: TimeInputProps) {
  const fallbackLocale = useLocale()
  const locale = localeProp ?? fallbackLocale
  const [internal, setInternal] = useState(defaultValue)
  const segments = useDateField({
    value: valueProp ?? internal,
    onChange: (next) => {
      setInternal(next)
      onChange?.(next)
    },
    kind: "time",
    locale,
    hourCycle,
    disabled: isDisabled,
  })
  return (
    <fieldset
      data-time-field-input=""
      aria-label={ariaLabel}
      aria-disabled={isDisabled || undefined}
      className={cn(
        "squircle flex h-7.5 items-center rounded-(--radius-control) bg-background px-3 text-sm shadow-(--elevation-input) focus-within:shadow-(--elevation-input-focus) aria-disabled:bg-muted aria-disabled:text-disabled-foreground dark:bg-card",
        className,
      )}
    >
      <DateSegments segments={segments} />
    </fieldset>
  )
}
