import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@openmers/ui"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { CalculatorFields } from "./CalculatorFields"
import { CurrencyFees } from "./CurrencyFees"
import {
  CALCULATOR_DEFS,
  type CalcDef,
  type CalcForm,
  emptyCalculatorArgs,
  findCalculator,
} from "./shippingCalculators"

/** Calculator type plus its structured argument fields, mirrored from the core calculator schemas. */
export function ShippingCalculatorEditor({
  code,
  form,
  currencyForms,
  currencies,
  disabled,
  error,
  onChange,
  onCurrencyFormsChange,
}: {
  code: string
  form: CalcForm
  /** Extra argument sets by currency code. */
  currencyForms: Record<string, CalcForm>
  /** Currencies the store sells in; empty when the admin cannot list channels. */
  currencies: string[]
  disabled: boolean
  error?: string
  onChange: (code: string, form: CalcForm) => void
  onCurrencyFormsChange: (forms: Record<string, CalcForm>) => void
}) {
  const currency = useChannelCurrency()
  const def: CalcDef | undefined = findCalculator(code)

  function changeCode(next: string) {
    const nextDef = findCalculator(next)
    onChange(next, nextDef ? emptyCalculatorArgs(nextDef) : {})
  }

  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="text-sm font-medium text-foreground">{m.calculator()}</legend>
      <div className="flex max-w-sm flex-col gap-1">
        <Label htmlFor="calculator-code">{m.calculator_type()}</Label>
        <Select value={code} disabled={disabled} onValueChange={changeCode}>
          <SelectTrigger id="calculator-code" aria-label={m.calculator_type()}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CALCULATOR_DEFS.map((option) => (
              <SelectItem key={option.code} value={option.code}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {def ? (
        <Text size="small" className="text-muted-foreground">
          {def.description}
        </Text>
      ) : null}
      {def ? (
        <CalculatorFields
          currency={currency}
          def={def}
          form={form}
          disabled={disabled}
          onChange={(next) => onChange(code, next)}
        />
      ) : null}
      {def ? (
        <CurrencyFees
          def={def}
          forms={currencyForms}
          currencies={currencies}
          disabled={disabled}
          onChange={onCurrencyFormsChange}
        />
      ) : null}
      {error ? (
        <Hint variant="error" aria-live="polite">
          {error}
        </Hint>
      ) : null}
    </fieldset>
  )
}
