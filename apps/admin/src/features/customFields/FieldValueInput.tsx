import { SIGNED_MEASURES, unitsOf } from "@openmers/contract/fieldKinds"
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
import { LANGUAGE_CODES } from "../../lib/languageCodes"
import { languageName } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { type FieldDefinition, localTime } from "./fieldTypes"
import { JsonInput, LinkInput, MeasureInput, MoneyInput } from "./PartInputs"
import { ReferenceInput } from "./ReferenceInput"

/** Radix Select forbids empty values; this one means "not filled in". */
const NONE = "__none__"

/** Every language by name; one stored by an import that is not offered is kept. */
const languageOptions = (stored: string) =>
  [...new Set([...LANGUAGE_CODES, ...(stored ? [stored.toLowerCase()] : [])])]
    .map((code) => ({ value: code, label: languageName(code) }))
    .sort((a, b) => a.label.localeCompare(b.label))

const numberOrNull = (text: string) => (text === "" ? null : Number(text))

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
  const part = { id, label, value, disabled, onChange }
  const units = unitsOf(type, rules.measure)
  if (units) {
    return (
      <MeasureInput {...part} units={units} signed={SIGNED_MEASURES.has(rules.measure ?? "")} />
    )
  }
  if (type === "money") return <MoneyInput {...part} />
  if (type === "link") return <LinkInput {...part} />
  if (type === "json") return <JsonInput {...part} />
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
  if (type === "language") {
    return (
      <Choice
        id={id}
        value={text.toLowerCase()}
        options={languageOptions(text)}
        disabled={disabled}
        onChange={onChange}
      />
    )
  }
  if (type === "reference") {
    return (
      <ReferenceInput
        id={id}
        label={label}
        to={rules.to ?? ""}
        files={rules.files}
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
      type={type === "url" || type === "date" || type === "email" ? type : "text"}
      value={text}
      placeholder={type === "url" ? "https://" : undefined}
      onChange={(event) => onChange(event.target.value || null)}
    />
  )
}
