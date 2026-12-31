import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { currencyLabel } from "../../lib/currencies"
import { m } from "../../paraglide/messages.js"
import { CalculatorFields } from "./CalculatorFields"
import { type CalcDef, type CalcForm, emptyCalculatorArgs } from "./shippingCalculators"

/** The calculator's fees repeated per extra currency; carts in a currency without one skip the method. */
export function CurrencyFees({
  def,
  forms,
  currencies,
  disabled,
  onChange,
}: {
  def: CalcDef
  forms: Record<string, CalcForm>
  currencies: string[]
  disabled: boolean
  onChange: (forms: Record<string, CalcForm>) => void
}) {
  const used = Object.keys(forms)
  const free = currencies.filter((currency) => !used.includes(currency))
  if (used.length === 0 && currencies.length < 2) return null

  function remove(currency: string) {
    onChange(Object.fromEntries(Object.entries(forms).filter(([code]) => code !== currency)))
  }

  return (
    <div className="flex flex-col gap-3">
      <Text size="small" className="text-muted-foreground">
        {m.the_fees_above_are_in_the_channels_default()}
      </Text>
      {used.map((currency) => (
        <fieldset
          key={currency}
          aria-label={m.fees({ currency })}
          className="flex flex-col gap-3 border-border border-t pt-3"
          disabled={disabled}
        >
          <div className="flex items-center justify-between gap-2">
            <Text size="small" weight="plus">
              {currency}
            </Text>
            {disabled ? null : (
              <Button
                type="button"
                size="small"
                variant="secondary"
                aria-label={m.remove_fees({ currency })}
                onClick={() => remove(currency)}
              >
                <Trash2 aria-hidden />
                {m.remove_2()}
              </Button>
            )}
          </div>
          <CalculatorFields
            currency={currency}
            idPrefix={`${currency}-`}
            def={def}
            form={forms[currency] ?? {}}
            disabled={disabled}
            onChange={(form) => onChange({ ...forms, [currency]: form })}
          />
        </fieldset>
      ))}
      {disabled || free.length === 0 ? null : (
        <div className="flex max-w-sm flex-col gap-1">
          <Label htmlFor="add-fee-currency">{m.add_fees_in_another_currency()}</Label>
          <Select
            value=""
            onValueChange={(currency) =>
              onChange({ ...forms, [currency]: emptyCalculatorArgs(def) })
            }
          >
            <SelectTrigger id="add-fee-currency" aria-label={m.add_fees_in_another_currency()}>
              <SelectValue placeholder={m.select_a_currency()} />
            </SelectTrigger>
            <SelectContent>
              {free.map((currency) => (
                <SelectItem key={currency} value={currency}>
                  {currencyLabel(currency)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  )
}
