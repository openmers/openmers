import type { OfferCountdown } from "@openmers/contract/offers"
import { ColorInput, Hint, Input, Label, NumberInput } from "@openmers/ui"
import { useId } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { SwitchRow } from "../../components/SettingsPage"
import { dateInput, dateMs } from "../../lib/dateInput"
import { m } from "../../paraglide/messages.js"
import type { OfferField } from "./fields"

type Set = (key: string, value: unknown) => void

/** Settings of one group; a field whose `when` does not hold is left out. */
export function ConfigFields({
  fields,
  config,
  onSet,
}: {
  fields: OfferField[]
  config: Record<string, unknown>
  onSet: Set
}) {
  const shown = fields.filter(({ when }) => !when || when(config))
  const colors = shown.filter(({ type }) => type === "color")
  const others = shown.filter(({ type }) => type !== "color")
  return (
    <>
      {colors.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {colors.map((field) => (
            <ConfigField key={field.key} field={field} value={config[field.key]} onSet={onSet} />
          ))}
        </div>
      ) : null}
      {others.map((field) => (
        <ConfigField key={field.key} field={field} value={config[field.key]} onSet={onSet} />
      ))}
    </>
  )
}

function ConfigField({ field, value, onSet }: { field: OfferField; value: unknown; onSet: Set }) {
  const id = useId()
  const { key, label, hint } = field
  const text = typeof value === "string" ? value : ""
  if (field.type === "switch") {
    const checked = value === true
    return (
      <SwitchRow label={label} hint={hint} checked={checked} onChange={(on) => onSet(key, on)} />
    )
  }
  if (field.type === "choice") {
    return (
      <ChoiceField
        id={id}
        label={label}
        value={text}
        options={field.options}
        disabled={false}
        onChange={(next) => onSet(key, next)}
      />
    )
  }
  if (field.type === "countdown") {
    return (
      <CountdownField
        label={label}
        value={value as OfferCountdown}
        onChange={(next) => onSet(key, next)}
      />
    )
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {field.type === "color" ? (
        <ColorInput id={id} value={text} onValueChange={(next) => onSet(key, next || null)} />
      ) : (
        <Input
          id={id}
          maxLength={field.max}
          value={text}
          onChange={(event) => onSet(key, event.target.value)}
        />
      )}
      {hint ? <Hint>{hint}</Hint> : null}
    </div>
  )
}

function CountdownField({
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
