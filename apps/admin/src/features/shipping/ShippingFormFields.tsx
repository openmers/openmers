import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import type { FieldErrors, ShippingField } from "./shippingForm"

const NONE = "__none__"

type SelectFieldProps = {
  id: string
  label: string
  value: string
  placeholder: string
  disabled: boolean
  options: { value: string; label: string }[]
  optionalLabel?: string
  error?: string
  onChange: (value: string) => void
}

export function SelectField({
  id,
  label,
  value,
  placeholder,
  disabled,
  options,
  optionalLabel,
  error,
  onChange,
}: SelectFieldProps) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value === "" && optionalLabel ? NONE : value}
        disabled={disabled}
        onValueChange={(next) => onChange(next === NONE ? "" : next)}
      >
        <SelectTrigger
          id={id}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {optionalLabel ? <SelectItem value={NONE}>{optionalLabel}</SelectItem> : null}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? (
        <Hint id={`${id}-error`} variant="error" role="alert">
          {error}
        </Hint>
      ) : null}
    </div>
  )
}

export function FieldError({ name, errors }: { name: ShippingField; errors: FieldErrors }) {
  const error = errors[name]
  if (!error) return null
  return (
    <Hint id={`${name}-error`} variant="error" role="alert">
      {error}
    </Hint>
  )
}
