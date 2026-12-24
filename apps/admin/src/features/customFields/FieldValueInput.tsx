import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@openmers/ui"
import { RichTextEditor } from "../../components/RichTextEditor"
import { m } from "../../paraglide/messages.js"
import { type FieldDefinition, UNITS } from "./fieldTypes"
import { ReferenceInput } from "./ReferenceInput"

/** Radix Select forbids empty values; this one means "not filled in". */
const NONE = "__none__"

const numberOrNull = (text: string) => (text === "" ? null : Number(text))

/** Epoch milliseconds → the local `2026-05-01T09:30` a browser field takes. */
function localTime(value: unknown): string {
  if (typeof value !== "number") return ""
  const date = new Date(value)
  return new Date(value - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function Choice({
  id,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string
  value: string
  options: { value: string; label: string }[]
  disabled: boolean
  onChange: (value: string | null) => void
}) {
  return (
    <Select
      value={value || NONE}
      disabled={disabled}
      onValueChange={(next) => onChange(next === NONE ? null : next)}
    >
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{m.not_set()}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** The input of one value, by the field's type; an emptied one becomes `null`. */
export function FieldValueInput({
  id,
  label,
  field,
  value,
  disabled,
  onChange,
}: {
  id: string
  label: string
  field: FieldDefinition
  value: unknown
  disabled: boolean
  onChange: (value: unknown) => void
}) {
  const { type, rules } = field
  const units = UNITS[type]
  if (units) {
    const measure = (value ?? {}) as { value?: number; unit?: string }
    const unit = measure.unit ?? units[0]
    return (
      <div className="flex gap-2">
        <Input
          id={id}
          type="number"
          step="any"
          min={0}
          value={measure.value ?? ""}
          onChange={(event) => {
            const amount = numberOrNull(event.target.value)
            onChange(amount === null ? null : { value: amount, unit })
          }}
        />
        <Select
          value={unit}
          disabled={disabled}
          onValueChange={(next) =>
            onChange(measure.value === undefined ? null : { value: measure.value, unit: next })
          }
        >
          <SelectTrigger aria-label={m.unit({ label })} className="w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {units.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }
  if (type === "boolean") {
    return (
      <Choice
        id={id}
        value={typeof value === "boolean" ? String(value) : ""}
        options={[
          { value: "true", label: m.yes() },
          { value: "false", label: m.no() },
        ]}
        disabled={disabled}
        onChange={(next) => onChange(next === null ? null : next === "true")}
      />
    )
  }
  const text = typeof value === "string" ? value : ""
  if (rules.choices?.length) {
    return (
      <Choice
        id={id}
        value={text}
        options={rules.choices.map((choice) => ({ value: choice, label: choice }))}
        disabled={disabled}
        onChange={onChange}
      />
    )
  }
  if (type === "reference") {
    return (
      <ReferenceInput
        id={id}
        to={rules.to ?? ""}
        value={text}
        disabled={disabled}
        onChange={onChange}
      />
    )
  }
  if (type === "richText") {
    return <RichTextEditor value={text} disabled={disabled} onChange={onChange} />
  }
  if (type === "multiline") {
    return <Textarea id={id} value={text} onChange={(event) => onChange(event.target.value)} />
  }
  if (type === "integer" || type === "decimal" || type === "rating") {
    return (
      <Input
        id={id}
        type="number"
        step={type === "integer" ? 1 : "any"}
        min={rules.min ?? (type === "rating" ? 1 : undefined)}
        max={rules.max ?? (type === "rating" ? 5 : undefined)}
        value={typeof value === "number" ? value : ""}
        onChange={(event) => onChange(numberOrNull(event.target.value))}
      />
    )
  }
  if (type === "dateTime") {
    return (
      <Input
        id={id}
        type="datetime-local"
        value={localTime(value)}
        onChange={(event) =>
          onChange(event.target.value ? new Date(event.target.value).getTime() : null)
        }
      />
    )
  }
  if (type === "color") {
    return (
      <div className="flex gap-2">
        <Input
          type="color"
          aria-label={m.picker({ label })}
          className="w-14"
          value={/^#[0-9a-f]{6}$/i.test(text) ? text : ""}
          onChange={(event) => onChange(event.target.value)}
        />
        <Input id={id} value={text} onChange={(event) => onChange(event.target.value || null)} />
      </div>
    )
  }
  return (
    <Input
      id={id}
      type={type === "url" || type === "date" ? type : "text"}
      value={text}
      placeholder={type === "url" ? "https://" : undefined}
      onChange={(event) => onChange(event.target.value || null)}
    />
  )
}
