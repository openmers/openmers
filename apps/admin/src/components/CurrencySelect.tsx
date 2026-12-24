import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { CURRENCIES, currencyLabel, currencySign } from "../lib/currencies"
import { useActiveChannel } from "../lib/useChannelCurrency"
import { m } from "../paraglide/messages.js"

type Props = {
  id?: string
  value: string
  onChange: (code: string) => void
  /** Offers these alone, instead of the store's currencies followed by all others. */
  only?: readonly string[]
  /** Leaves these out. */
  without?: readonly string[]
  placeholder?: string
  disabled?: boolean
  "aria-label"?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

const byLabel = (codes: readonly string[]) =>
  codes
    .map((code) => ({ code, label: currencyLabel(code) }))
    .sort((a, b) => a.label.localeCompare(b.label))

const everyCurrency = byLabel(CURRENCIES)

/** A currency by its sign and name; the store's own come first. */
export function CurrencySelect({
  id,
  value,
  onChange,
  only,
  without = [],
  placeholder = m.select_a_currency(),
  disabled,
  ...aria
}: Props) {
  const channel = useActiveChannel()
  const own = only ?? channel?.currencies ?? []
  const first = value && !own.includes(value) && !CURRENCIES.includes(value) ? [value, ...own] : own
  const groups = [
    { label: m.store_currencies(), items: byLabel(first) },
    {
      label: m.other_currencies(),
      items: only ? [] : everyCurrency.filter((currency) => !first.includes(currency.code)),
    },
  ]
    .map((group) => ({ ...group, items: group.items.filter((i) => !without.includes(i.code)) }))
    .filter((group) => group.items.length > 0)

  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} {...aria}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {groups.map((group) => (
          <SelectGroup key={group.label}>
            {groups.length > 1 ? <SelectLabel>{group.label}</SelectLabel> : null}
            {group.items.map(({ code, label }) => (
              <SelectItem key={code} value={code} textValue={label}>
                <span aria-hidden className="w-7 shrink-0 text-muted-foreground">
                  {currencySign(code)}
                </span>
                {label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}
