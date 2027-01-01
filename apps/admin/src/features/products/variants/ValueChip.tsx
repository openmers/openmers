import { Hint, Input, Label, QuickField } from "@openmers/ui"

/** A text or whole number of a variant that most leave empty. */
export function ValueChip({
  id,
  label,
  value,
  number = false,
  max,
  error,
  hint,
  disabled,
  onChange,
}: {
  id: string
  label: string
  value: string
  number?: boolean
  max?: number
  error?: string
  hint?: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <QuickField label={label} value={value} invalid={Boolean(error)} disabled={disabled}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={number ? "number" : "text"}
        min={number && max === undefined ? 0 : undefined}
        max={max}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <Hint id={`${id}-error`} variant="error" role="alert">
          {error}
        </Hint>
      ) : hint ? (
        <Hint>{hint}</Hint>
      ) : null}
    </QuickField>
  )
}
