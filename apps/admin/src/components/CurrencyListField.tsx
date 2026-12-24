import { Hint, IconButton, Label } from "@openmers/ui"
import { X } from "@openmers/ui/icons"
import { currencyLabel, currencySign } from "../lib/currencies"
import { m } from "../paraglide/messages.js"
import { CurrencySelect } from "./CurrencySelect"

/** The currencies a store sells in: a list to remove from, and a choice of one to add. */
export function CurrencyListField({
  id,
  label,
  hint,
  error,
  value,
  fixed,
  onChange,
}: {
  id: string
  label: string
  hint?: string
  error?: string
  value: readonly string[]
  /** Cannot be removed. */
  fixed: string
  onChange: (codes: string[]) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <ul className="flex flex-wrap gap-2">
        {value.map((code) => (
          <li
            key={code}
            className="flex min-h-8 items-center gap-2 rounded-md border ps-3 pe-1 text-sm"
          >
            <span aria-hidden className="text-muted-foreground">
              {currencySign(code)}
            </span>
            {currencyLabel(code)}
            <IconButton
              type="button"
              size="small"
              variant="transparent"
              disabled={code === fixed}
              aria-label={m.remove_currency({ currency: code })}
              onClick={() => onChange(value.filter((item) => item !== code))}
            >
              <X />
            </IconButton>
          </li>
        ))}
      </ul>
      <CurrencySelect
        id={id}
        value=""
        without={value}
        placeholder={m.add_a_currency()}
        onChange={(code) => onChange([...value, code])}
      />
      {error ? <Hint variant="error">{error}</Hint> : hint ? <Hint>{hint}</Hint> : null}
    </div>
  )
}
