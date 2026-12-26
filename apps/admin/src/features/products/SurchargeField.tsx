import {
  CurrencyInput,
  Hint,
  Label,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { currencySymbol } from "../prices/money"
import type { SurchargeValues } from "./personalizationSurcharge"

const KINDS = [
  { value: "none", label: m.no_extra_price() },
  { value: "amount", label: m.an_amount() },
  { value: "percent", label: m.a_percentage_of_the_price() },
] as const
type Kind = (typeof KINDS)[number]["value"]

/** What filling in this field adds to the price of each piece. */
export function SurchargeField({
  id,
  value,
  shopCurrencies,
  onChange,
}: {
  id: string
  value: SurchargeValues
  shopCurrencies: readonly string[]
  onChange: (value: SurchargeValues) => void
}) {
  if (value.kind === "stored") return <Hint>{m.this_field_has_several_extra_prices()}</Hint>
  const stored = value.kind === "amount" ? Object.keys(value.amounts) : []
  const currencies = [...new Set([...shopCurrencies, ...stored])]
  const start: Record<Kind, SurchargeValues> = {
    none: { kind: "none" },
    amount: { kind: "amount", amounts: Object.fromEntries(currencies.map((code) => [code, ""])) },
    percent: { kind: "percent", percent: "" },
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="flex flex-col gap-1">
        <Label id={`${id}-label`} htmlFor={id}>
          {m.extra_price()}
        </Label>
        <Select value={value.kind} onValueChange={(kind) => onChange(start[kind as Kind])}>
          <SelectTrigger id={id} aria-labelledby={`${id}-label`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {KINDS.map((kind) => (
              <SelectItem key={kind.value} value={kind.value}>
                {kind.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Hint>{m.added_to_each_piece_when_the_field_is_filled()}</Hint>
      </div>
      {value.kind === "percent" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-percent`}>{m.percent()}</Label>
          <NumberInput
            id={`${id}-percent`}
            type="number"
            min={0}
            max={100}
            suffix="%"
            value={value.percent}
            onChange={(event) => onChange({ kind: "percent", percent: event.target.value })}
          />
        </div>
      ) : null}
      {value.kind === "amount" ? (
        <div className="flex flex-col gap-3">
          {currencies.map((currency) => (
            <div key={currency} className="flex flex-col gap-1">
              <Label htmlFor={`${id}-${currency}`}>{m.extra_price_in({ currency })}</Label>
              <CurrencyInput
                id={`${id}-${currency}`}
                symbol={currencySymbol(currency)}
                code={currency}
                value={value.amounts[currency] ?? ""}
                onChange={(event) =>
                  onChange({
                    kind: "amount",
                    amounts: { ...value.amounts, [currency]: event.target.value },
                  })
                }
              />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
