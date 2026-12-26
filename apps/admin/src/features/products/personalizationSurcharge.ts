import { m } from "../../paraglide/messages.js"
import { toMajorUnits, toMinorUnits } from "../prices/money"

/** What filling in a field adds to the price, as typed. */
export type SurchargeValues =
  | { kind: "none" }
  | { kind: "amount"; amounts: Record<string, string> }
  | { kind: "percent"; percent: string }
  /** Several rules on one field, written through the API: kept as they are. */
  | { kind: "stored"; rules: Record<string, unknown>[] }

type Rule = Record<string, unknown>
const isRecord = (value: unknown): value is Rule =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** The stored rules of one field → its form values. */
export function toSurcharge(rules: unknown, key: unknown): SurchargeValues {
  const own = Array.isArray(rules) ? rules.filter(isRecord).filter((r) => r.when === key) : []
  const [rule] = own
  if (!rule) return { kind: "none" }
  if (own.length > 1) return { kind: "stored", rules: own }
  if (typeof rule.percent === "number") return { kind: "percent", percent: String(rule.percent) }
  const amounts = isRecord(rule.amount)
    ? rule.amount
    : typeof rule.currency === "string"
      ? { [rule.currency]: rule.amount }
      : {}
  return {
    kind: "amount",
    amounts: Object.fromEntries(
      Object.entries(amounts).flatMap(([currency, minor]) =>
        typeof minor === "number" ? [[currency, toMajorUnits(minor, currency)]] : [],
      ),
    ),
  }
}

/** Form values → stored rules of the field with this key. */
export function toSurchargeRules(value: SurchargeValues, key: string): Rule[] {
  if (value.kind === "stored") return value.rules.map((rule) => ({ ...rule, when: key }))
  if (value.kind === "percent") return [{ when: key, percent: Number(value.percent) }]
  if (value.kind === "none") return []
  const amount = Object.fromEntries(
    Object.entries(value.amounts).map(([currency, text]) => [
      currency,
      toMinorUnits(text, currency) ?? 0,
    ]),
  )
  return [{ when: key, amount }]
}

export function surchargeProblem(value: SurchargeValues, position: number): string | null {
  if (value.kind === "percent") {
    const text = value.percent.trim()
    return /^\d+$/.test(text) && Number(text) <= 100
      ? null
      : m.field_extra_percent_from_0_to_100({ position })
  }
  if (value.kind !== "amount") return null
  const amounts = Object.entries(value.amounts)
  const complete =
    amounts.length > 0 && amounts.every(([currency, text]) => toMinorUnits(text, currency) !== null)
  return complete ? null : m.field_extra_price_in_every_currency({ position })
}
