import type { OfferCountdown } from "@openmers/contract/offers"
import { ColorInput, cn, Hint, Input, NumberInput, Textarea } from "@openmers/ui"
import { useId } from "react"
import { RecordListField } from "../../components/RecordListField"
import { MoneyField, ScaledInput } from "../../components/ScaledInput"
import { SwitchRow } from "../../components/SettingsPage"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { ChoiceSetting } from "./ChoiceSetting"
import { CountdownField } from "./CountdownField"
import { FieldLabel } from "./FieldLabel"
import type { OfferField } from "./fields"
import type { Config } from "./fields/types"
import { ImageField } from "./ImageField"
import { LinesField } from "./LinesField"
import { ListField } from "./ListField"

type Set = (key: string, value: unknown) => void
/** Values one setting may get next. */
type Expect = (key: string, values: unknown[]) => void

/** Settings that need the whole width of their card. */
const isWide = (field: OfferField) =>
  ["switch", "lines", "list", "records", "countdown", "image"].includes(field.type) ||
  (field.type === "text" && Boolean(field.long || field.wide))

/** Settings of one card, two in a row where they are short; one whose `when` does not hold is left out. */
export function ConfigFields({
  fields,
  config,
  root = config,
  onSet,
  onExpect,
}: {
  fields: OfferField[]
  config: Config
  /** The whole config when these are the fields of a row in a list. */
  root?: Config
  onSet: Set
  onExpect: Expect
}) {
  const shown = fields.filter(({ when }) => !when || when(config, root))
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-x-3 gap-y-4 @sm:grid-cols-2">
        {shown.map((field) => (
          <div
            key={`${field.type}-${field.key}`}
            // a name on two lines moves no box out of its row
            className={cn("flex min-w-0 flex-col justify-end", isWide(field) && "@sm:col-span-2")}
          >
            <ConfigField
              field={field}
              value={config[field.key]}
              root={root}
              onSet={onSet}
              onExpect={onExpect}
            />
          </div>
        ))}
      </div>
    </div>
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
  onExpect,
}: {
  field: OfferField
  value: unknown
  root: Config
  onSet: Set
  onExpect: Expect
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
        <ChoiceSetting
          id={id}
          label={label}
          hint={hint}
          value={text}
          options={field.options}
          onChange={set}
          onExpect={(values) => onExpect(key, values)}
        />
      )
    case "countdown":
      return <CountdownField label={label} value={value as OfferCountdown} onChange={set} />
    case "list":
      return (
        <ListField
          field={field}
          value={value as Config[]}
          root={root}
          onChange={set}
          onExpect={(values) => onExpect(key, values)}
        />
      )
    case "lines":
      return <LinesField label={label} hint={hint} value={value as string[]} onChange={set} />
    case "image":
      return <ImageField id={id} label={label} value={text} onChange={set} />
    case "money":
      return (
        <div className="flex flex-col gap-1">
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
      <FieldLabel id={id} label={label} hint={hint} />
      {field.type === "color" ? (
        <ColorInput id={id} value={text} onValueChange={(next) => set(next || null)} />
      ) : field.type === "number" ? (
        <NumberInput
          id={id}
          type="number"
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
    </div>
  )
}
