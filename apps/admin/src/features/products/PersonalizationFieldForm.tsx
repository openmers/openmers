import { Checkbox, Input, Label } from "@openmers/ui"
import {
  AlignLeft,
  AtSign,
  Calendar,
  CalendarClock,
  Check,
  ExternalLink,
  Hash,
  Image,
  List,
  type LucideIcon,
  Palette,
  Percent,
  Type,
} from "@openmers/ui/icons"
import { type TypeGroup, TypePicker } from "../../components/TypePicker"
import { m } from "../../paraglide/messages.js"
import { ChoicesField } from "../customFields/ChoicesField"
import type { PersonalizationFieldType, PersonalizationFieldValues } from "./personalizationForm"
import { SurchargeField } from "./SurchargeField"

/** What the list offers; a text over several lines is a text with a setting. */
type Kind = PersonalizationFieldType | "multiline"

const LOOKS: Record<Kind, [string, LucideIcon]> = {
  text: [m.single_line_text(), Type],
  multiline: [m.multi_line_text(), AlignLeft],
  select: [m.choice_list(), List],
  email: [m.email(), AtSign],
  image: [m.image(), Image],
  integer: [m.whole_number(), Hash],
  decimal: [m.decimal_number(), Percent],
  url: [m.web_address(), ExternalLink],
  date: [m.date(), Calendar],
  dateTime: [m.date_and_time(), CalendarClock],
  boolean: [m.checkbox(), Check],
  color: [m.color(), Palette],
}
const of = (title: string, ...kinds: Kind[]) => ({
  title,
  options: kinds.map((id) => ({ id, label: LOOKS[id][0], icon: LOOKS[id][1] })),
})
const GROUPS: TypeGroup[] = [
  of(m.recommended(), "text", "select", "image"),
  of(m.text(), "text", "multiline", "email"),
  of(m.numbers(), "integer", "decimal"),
  of(m.date_and_time(), "date", "dateTime"),
  of(m.other(), "boolean", "color", "url"),
]

const kindOf = (field: PersonalizationFieldValues): Kind =>
  field.type === "text" && field.multiline ? "multiline" : field.type
export const personalizationLook = (field: PersonalizationFieldValues) => LOOKS[kindOf(field)]

/** One question to the buyer: what it is called, what they answer with and what it costs. */
export function PersonalizationFieldForm({
  field,
  currencies,
  onChange,
}: {
  field: PersonalizationFieldValues
  currencies: readonly string[]
  onChange: (field: PersonalizationFieldValues) => void
}) {
  const id = "personalization-field"
  const update = (patch: Partial<PersonalizationFieldValues>) => onChange({ ...field, ...patch })
  const number = (name: "min" | "max", label: string) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`${id}-${name}`}>{label}</Label>
      <Input
        id={`${id}-${name}`}
        type="number"
        step="any"
        value={field[name]}
        onChange={(event) => update({ [name]: event.target.value })}
      />
    </div>
  )
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-label`}>{m.label()}</Label>
        <Input
          id={`${id}-label`}
          maxLength={200}
          value={field.label}
          placeholder={m.engraving_text()}
          onChange={(event) => update({ label: event.target.value })}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label id={`${id}-type-label`} htmlFor={`${id}-type`}>
          {m.type()}
        </Label>
        <TypePicker
          id={`${id}-type`}
          labelledBy={`${id}-type-label`}
          groups={GROUPS}
          value={kindOf(field)}
          onChange={(next) =>
            update(
              next === "multiline"
                ? { type: "text", multiline: true }
                : { type: next as PersonalizationFieldType, multiline: false },
            )
          }
        />
      </div>
      {field.type === "select" ? (
        <ChoicesField
          id={`${id}-option`}
          value={field.options}
          onChange={(options) => update({ options })}
        />
      ) : null}
      {field.type === "text" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-maxLength`}>{m.max_length()}</Label>
          <Input
            id={`${id}-maxLength`}
            type="number"
            min={1}
            max={1000}
            value={field.maxLength}
            onChange={(event) => update({ maxLength: event.target.value })}
          />
        </div>
      ) : null}
      {field.type === "integer" || field.type === "decimal" ? (
        <div className="grid grid-cols-2 gap-3">
          {number("min", m.lowest_value())}
          {number("max", m.highest_value())}
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-required`}
          checked={field.required}
          onCheckedChange={(required) => update({ required })}
        />
        <Label htmlFor={`${id}-required`}>{m.required()}</Label>
      </div>
      <SurchargeField
        id={`${id}-surcharge`}
        value={field.surcharge}
        shopCurrencies={currencies}
        onChange={(surcharge) => update({ surcharge })}
      />
    </>
  )
}
