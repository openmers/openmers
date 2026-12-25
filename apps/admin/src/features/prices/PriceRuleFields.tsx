import {
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { SwitchRow } from "../../components/SettingsPage"
import { currencyLabel } from "../../lib/currencies"
import { formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { currencyFractionDigits } from "./money"
import type { PriceList } from "./priceForm"
import { applyRule, NO_SOURCE, type RuleValues, readRule } from "./priceRule"
import { type DailyRate, rateText } from "./useDailyRate"

const rateDay = new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium", timeZone: "UTC" })

/** Where a list takes its prices from, how they change on the way, and an example of it. */
export function PriceRuleFields({
  value,
  sources,
  currency,
  daily,
  onChange,
}: {
  value: RuleValues
  sources: PriceList[]
  /** Of the list the prices are for. */
  currency: string
  daily: DailyRate
  onChange: (value: RuleValues) => void
}) {
  const set = (change: Partial<RuleValues>) => onChange({ ...value, ...change })
  const source = sources.find((list) => list.publicId === value.source)
  const { rule, problem } = source ? readRule(value, source, currency, daily.rate) : {}
  const converts = source !== undefined && source.currency !== currency
  const auto = converts && value.autoRate && Boolean(daily.rate)
  const sample = source ? 100 * 10 ** currencyFractionDigits(source.currency) : 0
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor="rule-source">{m.take_prices_from()}</Label>
        <Select value={value.source} onValueChange={(next) => set({ source: next })}>
          <SelectTrigger id="rule-source">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_SOURCE}>{m.no_list_prices_are_typed_in()}</SelectItem>
            {sources.map((list) => (
              <SelectItem key={list.publicId} value={list.publicId}>
                {list.name} ({list.currency})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {source ? (
        <>
          <div className="grid items-start gap-3 sm:grid-cols-3">
            {converts ? (
              <div className="flex flex-col gap-1">
                <Label htmlFor="rule-rate">
                  {m.n1_in({ currency: source.currency, currency2: currency })}
                </Label>
                <Input
                  id="rule-rate"
                  inputMode="decimal"
                  value={auto ? String(daily.rate) : value.rate}
                  disabled={auto}
                  onChange={(event) => set({ rate: event.target.value })}
                />
                <Hint>{currencyLabel(currency)}</Hint>
              </div>
            ) : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="rule-percent">{m.price_adjustment()}</Label>
              <div className="flex gap-2">
                <Input
                  id="rule-percent"
                  inputMode="decimal"
                  value={value.percent}
                  onChange={(event) => set({ percent: event.target.value })}
                />
                <Select
                  value={value.direction}
                  onValueChange={(next) => set({ direction: next as RuleValues["direction"] })}
                >
                  <SelectTrigger aria-label={m.increase_or_decrease()}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="down">{m.decrease()}</SelectItem>
                    <SelectItem value="up">{m.increase()}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="rule-ending">{m.prices_end_in()}</Label>
              <Input
                id="rule-ending"
                inputMode="numeric"
                placeholder="99"
                value={value.ending}
                onChange={(event) => set({ ending: event.target.value })}
              />
              <Hint>{m.n99_gives_24_99_empty_no_rounding()}</Hint>
            </div>
          </div>
          {converts && daily.rate && daily.day ? (
            <SwitchRow
              label={m.update_rate_daily()}
              hint={m.update_rate_daily_hint({
                rate: rateText(source.currency, currency, daily.rate),
                day: rateDay.format(Date.parse(daily.day)),
              })}
              checked={value.autoRate}
              // typing goes on from the bank's rate
              onChange={(autoRate) => set({ autoRate, rate: String(daily.rate) })}
            />
          ) : null}
          <SwitchRow
            label={m.include_compare_at()}
            hint={m.include_compare_at_hint()}
            checked={value.compareAt}
            onChange={(compareAt) => set({ compareAt })}
          />
          {problem || !rule ? (
            // A rate nobody typed yet is missing, not wrong.
            <Hint variant={value.rate.trim() === "" ? "info" : "error"} role="alert">
              {problem}
            </Hint>
          ) : (
            <Hint>
              {m.rule_example({
                from: formatMoney(sample, source.currency),
                to: formatMoney(applyRule(rule, sample, source.currency, currency), currency),
              })}
            </Hint>
          )}
        </>
      ) : null}
    </>
  )
}
