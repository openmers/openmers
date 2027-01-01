import type { ConditionOp } from "@openmers/contract/fieldUses"
import { Input, Label } from "@openmers/ui"
import { FieldValueInput } from "./FieldValueInput"
import type { FieldDefinition } from "./fieldTypes"

const NUMBERS = ["integer", "decimal", "rating"]

/** What a field is compared with, in the input its values are written in; kept as a text. */
export function FieldConditionValue({
  id,
  label,
  definition,
  op,
  value,
  disabled,
  onChange,
}: {
  id: string
  label: string
  definition: FieldDefinition
  op: ConditionOp
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const { type, rules } = definition
  // a part of an address is no address yet
  if (op === "contains" || op === "not_contains" || op === "starts_with") {
    return (
      <Input
        id={id}
        aria-label={label}
        maxLength={200}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  }
  const typed = NUMBERS.includes(type)
    ? value === ""
      ? null
      : Number(value)
    : type === "boolean"
      ? value === "true" || (value === "false" ? false : null)
      : value
  const { choices, to, files } = rules
  return (
    <>
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <FieldValueInput
        id={id}
        label={label}
        field={{ ...definition, rules: { choices, to, files } }}
        value={typed}
        disabled={disabled}
        onChange={(next) => onChange(next === null ? "" : String(next))}
      />
    </>
  )
}
