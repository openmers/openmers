import { m } from "../../paraglide/messages.js"
import { currencyFractionDigits } from "./money"
import type { PriceList } from "./priceForm"

export const NO_SOURCE = "none"

export type Rule = NonNullable<PriceList["follow"]>

/** The rule as typed: the percentage is positive, `direction` says which way it goes. */
export type RuleValues = {
  source: string
  rate: string
  percent: string
  direction: "up" | "down"
  ending: string
  compareAt: boolean
  /** Take the rate from the central bank, new every working day. */
  autoRate: boolean
}

export function toRuleValues(rule: Rule | null | undefined, source = NO_SOURCE): RuleValues {
  return {
    source: rule?.sourcePublicId ?? source,
    rate: rule ? String(rule.rate) : "",
    percent: String(Math.abs(rule?.percent ?? 0)),
    direction: rule && rule.percent > 0 ? "up" : "down",
    ending: rule?.ending == null ? "" : String(rule.ending),
    compareAt: rule?.compareAt !== false,
    // a new rule keeps up by itself, an existing one stays as it was set
    autoRate: rule ? rule.autoRate === true : true,
  }
}

export const decimal = (text: string) => Number(text.trim().replace(",", ".") || Number.NaN)

/**
 * The rule to send, or what is wrong with it; `source` is the chosen list. `daily` is the bank's rate:
 * `undefined` while it loads, `null` when there is none for these currencies.
 */
export function readRule(
  values: RuleValues,
  source: PriceList,
  currency: string,
  daily?: number | null,
): { rule: Rule; problem: string | null } {
  const percent = values.percent.trim() === "" ? 0 : decimal(values.percent)
  const converts = source.currency !== currency
  const auto = converts && values.autoRate && daily !== null
  const rule: Rule = {
    sourcePublicId: source.publicId,
    rate: converts ? (auto && daily) || decimal(values.rate) : 1,
    // `|| 0`: no "minus zero"
    percent: (values.direction === "down" ? -percent : percent) || 0,
    ending: values.ending.trim() === "" ? null : Number(values.ending),
    compareAt: values.compareAt,
    ...(auto ? { autoRate: true } : {}),
  }
  const { rate, ending } = rule
  const problem = !(rate > 0)
    ? m.enter_an_exchange_rate_above_0()
    : !(percent >= 0 && percent <= (values.direction === "down" ? 99 : 1000))
      ? m.adjustment_out_of_range()
      : ending !== null && !(Number.isInteger(ending) && ending >= 0 && ending <= 99)
        ? m.the_price_ending_is_a_whole_number_from()
        : null
  return { rule, problem }
}

/** What the rule makes of an amount in minor units, as the server calculates it. */
export function applyRule(rule: Rule, amount: number, from: string, to: string): number {
  const shift = 10 ** (currencyFractionDigits(to) - currencyFractionDigits(from))
  const raw = amount * rule.rate * (1 + rule.percent / 100) * shift
  if (rule.ending === null) return Math.max(1, Math.round(raw))
  return Math.max(rule.ending || 100, Math.round((raw - rule.ending) / 100) * 100 + rule.ending)
}

/** Said when one list has the tax in its prices and the other does not: the rule changes no tax. */
export function taxNote(source: PriceList, list: Pick<PriceList, "currency" | "includesTax">) {
  if (source.includesTax === list.includesTax) return null
  const currencies = { from: source.currency, to: list.currency }
  return list.includesTax ? m.rate_tax_note_in(currencies) : m.rate_tax_note_out(currencies)
}
