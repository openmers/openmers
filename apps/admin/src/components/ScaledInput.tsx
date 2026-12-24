import { Input, Label } from "@openmers/ui"
import { type ComponentProps, useState } from "react"
import {
  currencyFractionDigits,
  fromScaledInteger,
  toScaledInteger,
} from "../features/prices/money"
import { m } from "../paraglide/messages.js"

/** Not a number on purpose, so the form's own integer check refuses it. */
const INVALID = "invalid"

type Typed = { text: string; value: string; digits: number }

/**
 * Edits a stored integer as the decimal people write: 1250 with two digits is shown as 12.50. `value`
 * and `onChange` stay in the stored unit, so the form around it keeps handling plain integers.
 */
export function ScaledInput({
  value,
  digits,
  onChange,
  ...props
}: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: string
  digits: number
  onChange: (value: string) => void
}) {
  // What was typed is kept while it stands for `value`; otherwise "5." would jump to "5.00".
  const [typed, setTyped] = useState<Typed | null>(null)
  const current = typed && typed.value === value && typed.digits === digits
  return (
    <Input
      {...props}
      inputMode={digits > 0 ? "decimal" : "numeric"}
      value={current ? typed.text : fromScaledInteger(value, digits)}
      onChange={(event) => {
        const text = event.target.value
        const next = text.trim() === "" ? "" : String(toScaledInteger(text, digits) ?? INVALID)
        setTyped({ text, value: next, digits })
        onChange(next)
      }}
    />
  )
}

/**
 * Labelled amount in the given currency; without a known currency it stays in minor units. `null` =
 * still loading: typing waits, or the same digits would change their meaning.
 */
export function MoneyField({
  label,
  currency,
  ...props
}: Omit<ComponentProps<typeof ScaledInput>, "digits"> & {
  id: string
  label: string
  currency: string | null | undefined
}) {
  return (
    <>
      <Label htmlFor={props.id}>{`${label} (${currency ?? m.minor_units()})`}</Label>
      <ScaledInput
        {...props}
        disabled={props.disabled || currency === null}
        digits={currency ? currencyFractionDigits(currency) : 0}
      />
    </>
  )
}
