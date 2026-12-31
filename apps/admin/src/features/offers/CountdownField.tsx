import type { OfferCountdown } from "@openmers/contract/offers"
import { Input, Label, NumberInput } from "@openmers/ui"
import { useId } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { dateInput, dateMs } from "../../lib/dateInput"
import { m } from "../../paraglide/messages.js"

/** What a countdown runs to. */
export function CountdownField({
  label,
  value,
  onChange,
}: {
  label: string
  value: OfferCountdown
  onChange: (value: OfferCountdown) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-wrap items-end gap-3">
      <ChoiceField
        id={id}
        label={label}
        value={value.kind}
        options={[
          { value: "none", label: m.offers_countdown_none() },
          { value: "day", label: m.offers_countdown_day() },
          { value: "date", label: m.offers_countdown_date() },
          { value: "visitor", label: m.offers_countdown_visitor() },
        ]}
        disabled={false}
        onChange={(kind) => onChange({ ...value, kind: kind as OfferCountdown["kind"] })}
      />
      {value.kind === "date" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-until`}>{m.offers_countdown_until()}</Label>
          <Input
            id={`${id}-until`}
            type="datetime-local"
            value={dateInput(value.until)}
            onChange={(event) => onChange({ ...value, until: dateMs(event.target.value) })}
          />
        </div>
      ) : null}
      {value.kind === "visitor" ? (
        <div className="flex w-32 flex-col gap-1">
          <Label htmlFor={`${id}-minutes`}>{m.offers_countdown_minutes()}</Label>
          <NumberInput
            id={`${id}-minutes`}
            type="number"
            min={1}
            max={43_200}
            value={value.minutes}
            onChange={(event) => {
              const minutes = Math.round(Number(event.target.value))
              if (minutes >= 1) onChange({ ...value, minutes })
            }}
          />
        </div>
      ) : null}
    </div>
  )
}
