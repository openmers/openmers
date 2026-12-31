import type { OfferCountdown } from "@openmers/contract/offers"
import { ColorInput, Hint, Input, Label, NumberInput, Textarea } from "@openmers/ui"
import { useId } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { RecordListField } from "../../components/RecordListField"
import { MoneyField, ScaledInput } from "../../components/ScaledInput"
import { SwitchRow } from "../../components/SettingsPage"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { CountdownField } from "./CountdownField"
import type { OfferField } from "./fields"
import type { Config } from "./fields/types"
import { ImageField } from "./ImageField"
import { LinesField } from "./LinesField"
import { ListField } from "./ListField"

type Set = (key: string, value: unknown) => void

/** Settings of one group; a field whose `when` does not hold is left out. */
export function ConfigFields({
  fields,
  config,
  root = config,
  onSet,
}: {
  fields: OfferField[]
  config: Config
  /** The whole config when these are the fields of a row in a list. */
  root?: Config
  onSet: Set
}) {
  const shown = fields.filter(({ when }) => !when || when(config, root))
  const colors = shown.filter(({ type }) => type === "color")
  const others = shown.filter(({ type }) => type !== "color")
  const one = (field: OfferField) => (
    <ConfigField
      key={`${field.type}-${field.key}`}
      field={field}
      value={config[field.key]}
      root={root}
      onSet={onSet}
    />
  )
  return (
    <>
      {colors.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{colors.map(one)}</div>
      ) : null}
      {others.map(one)}
    </>
  )
}

const amount = (text: string, onSet: (value: number) => void) => {
  const value = Number(text)
  if (text !== "" && Number.isInteger(value)) onSet(value)
}

function ConfigField({
  field,
  value,
  root,
  onSet,
}: {
  field: OfferField
  value: unknown
  root: Config
  onSet: Set
}) {
  const id = useId()
  const currency = useChannelCurrency()
  const { key, label, hint } = field
  const text = typeof value === "string" ? value : ""
  const number = typeof value === "number" ? value : 0
  const set = (next: unknown) => onSet(key, next)
  switch (field.type) {
    case "switch":
      return <SwitchRow label={label} hint={hint} checked={value === true} onChange={set} />
    case "choice":
      return (
        <ChoiceField
          id={id}
          label={label}
          value={text}
          options={field.options}
          disabled={false}
          onChange={set}
        />
      )
    case "countdown":
      return <CountdownField label={label} value={value as OfferCountdown} onChange={set} />
    case "list":
      return <ListField field={field} value={value as Config[]} root={root} onChange={set} />
    case "lines":
      return <LinesField label={label} hint={hint} value={value as string[]} onChange={set} />
    case "image":
      return <ImageField id={id} label={label} value={text} onChange={set} />
    case "money":
      return (
        <div className="flex flex-col gap-1 sm:w-72">
          <MoneyField
            id={id}
            label={label}
            currency={currency}
            value={String(number)}
            onChange={(next) => amount(next, set)}
          />
          {hint ? <Hint>{hint}</Hint> : null}
        </div>
      )
    case "records": {
      const ids = Array.isArray(value) ? value.join(", ") : text
      return (
        <div className="flex flex-col gap-1">
          <RecordListField
            id={id}
            label={label}
            type={field.of}
            value={ids}
            single={field.single}
            disabled={false}
            onChange={(next) =>
              set(field.single ? next.trim() : next.split(",").flatMap((part) => part.trim() || []))
            }
          />
          {hint ? <Hint>{hint}</Hint> : null}
        </div>
      )
    }
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {field.type === "color" ? (
        <ColorInput id={id} value={text} onValueChange={(next) => set(next || null)} />
      ) : field.type === "number" ? (
        <NumberInput
          id={id}
          type="number"
          className="sm:w-72"
          min={field.min}
          max={field.max}
          value={field.optional && value === null ? "" : number}
          onChange={(event) =>
            field.optional && event.target.value === ""
              ? set(null)
              : amount(event.target.value, set)
          }
        />
      ) : field.type === "percent" ? (
        <ScaledInput
          id={id}
          digits={2}
          className="sm:w-72"
          value={String(number)}
          onChange={(next) => amount(next, set)}
        />
      ) : field.long ? (
        <Textarea
          id={id}
          rows={3}
          maxLength={field.max}
          value={text}
          onChange={(event) => set(event.target.value)}
        />
      ) : (
        <Input
          id={id}
          maxLength={field.max}
          value={text}
          onChange={(event) => set(event.target.value)}
        />
      )}
      {hint ? <Hint>{hint}</Hint> : null}
    </div>
  )
}
