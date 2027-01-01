import {
  CurrencyInput,
  Hint,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@openmers/ui"
import { useState } from "react"
import { CurrencySelect } from "../../components/CurrencySelect"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { currencySymbol, toMajorUnits, toMinorUnits } from "../prices/money"

type Props = {
  id: string
  /** Names the second control of the value. */
  label: string
  value: unknown
  disabled: boolean
  onChange: (value: unknown) => void
}

/** A number and its unit, such as 250 g. */
export function MeasureInput({
  id,
  label,
  value,
  disabled,
  onChange,
  units,
  signed,
}: Props & { units: readonly string[]; signed: boolean }) {
  const measure = (value ?? {}) as { value?: number; unit?: string }
  const unit = measure.unit ?? units[0]
  return (
    <div className="flex gap-2">
      <Input
        id={id}
        type="number"
        step="any"
        min={signed ? undefined : 0}
        value={measure.value ?? ""}
        onChange={(event) => {
          const { value: text } = event.target
          onChange(text === "" ? null : { value: Number(text), unit })
        }}
      />
      <Select
        value={unit}
        disabled={disabled}
        onValueChange={(next) =>
          onChange(measure.value === undefined ? null : { value: measure.value, unit: next })
        }
      >
        <SelectTrigger aria-label={m.unit({ label })} className="w-28">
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

/** An amount and its currency; stored in the smallest unit, like every price. */
export function MoneyInput({ id, label, value, disabled, onChange }: Props) {
  const own = useChannelCurrency()
  const money = (value ?? {}) as { amount?: number; currency?: string }
  const [chosen, setChosen] = useState(money.currency)
  const currency = money.currency ?? chosen ?? own ?? "USD"
  const stored = money.amount === undefined ? "" : toMajorUnits(money.amount, currency)
  // what is typed stays as it is, "12." included
  const [text, setText] = useState(stored)
  const same = toMinorUnits(text, currency) === (money.amount ?? null)
  return (
    <div className="flex flex-wrap gap-2">
      <div className="w-44">
        <CurrencyInput
          id={id}
          symbol={currencySymbol(currency)}
          code={currency}
          value={same || text !== "" ? text : stored}
          onChange={(event) => {
            setText(event.target.value)
            const amount = toMinorUnits(event.target.value, currency)
            onChange(amount === null ? null : { amount, currency })
          }}
        />
      </div>
      <div className="min-w-40 flex-1">
        <CurrencySelect
          aria-label={m.currency_of_2({ label })}
          value={currency}
          disabled={disabled}
          onChange={(next) => {
            setChosen(next)
            const amount = toMinorUnits(text, next)
            if (amount !== null) onChange({ amount, currency: next })
          }}
        />
      </div>
    </div>
  )
}

/** A web address and the words shown for it. */
export function LinkInput({ id, label, value, onChange }: Props) {
  const link = { text: "", url: "", ...(value as { text?: string; url?: string } | null) }
  const change = (next: { text: string; url: string }) =>
    onChange(next.text === "" && next.url === "" ? null : next)
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Input
        aria-label={m.link_text({ label })}
        placeholder={m.link_text_2()}
        maxLength={200}
        value={link.text}
        onChange={(event) => change({ ...link, text: event.target.value })}
      />
      <Input
        id={id}
        type="url"
        placeholder="https://"
        value={link.url}
        onChange={(event) => change({ ...link, url: event.target.value })}
      />
    </div>
  )
}

/** JSON as text. Until it is valid the text itself is the value, which the save refuses. */
export function JsonInput({ id, value, onChange }: Props) {
  const [text, setText] = useState(() =>
    value === undefined || value === null ? "" : JSON.stringify(value, null, 2),
  )
  const wrong = typeof value === "string"
  return (
    <div className="flex flex-col gap-1">
      <Textarea
        id={id}
        className="font-mono"
        spellCheck={false}
        placeholder={'{ "a": 1 }'}
        aria-invalid={wrong || undefined}
        aria-describedby={wrong ? `${id}-wrong` : undefined}
        value={text}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          if (next.trim() === "") return onChange(null)
          try {
            onChange(JSON.parse(next))
          } catch {
            onChange(next)
          }
        }}
      />
      {wrong ? (
        <Hint id={`${id}-wrong`} variant="error">
          {m.json_invalid()}
        </Hint>
      ) : null}
    </div>
  )
}
