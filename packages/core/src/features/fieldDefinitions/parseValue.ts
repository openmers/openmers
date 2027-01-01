import { SIGNED_MEASURES, unitsOf } from "@openmers/contract/fieldKinds"
import { sanitizeHtml } from "../../lib/sanitize"
import { webAddress, webLink } from "./parseLink"
import { Invalid, refuse } from "./refuse"
import type { FieldDefinition } from "./types"

/** Texts of one value; a rich text or a long note stays well inside the record's size limit. */
const MAX_TEXT = 10_000
const MAX_LIST = 100

type Rule = Pick<FieldDefinition, "type" | "list" | "translated" | "rules">

function text(raw: unknown, { type, rules }: Rule): string | null {
  if (typeof raw !== "string") return refuse("must be a text")
  const value = type === "richText" ? sanitizeHtml(raw).trim() : raw.trim()
  if (value === "") return null
  if (!["multiline", "richText"].includes(type) && value.includes("\n"))
    return refuse("must be a single line")
  if (value.length > (rules.max ?? MAX_TEXT)) {
    return refuse(`must be at most ${rules.max ?? MAX_TEXT} characters`)
  }
  if (rules.min !== undefined && value.length < rules.min) {
    return refuse(`must be at least ${rules.min} characters`)
  }
  if (rules.choices?.length && !rules.choices.includes(value)) {
    return refuse(`must be one of: ${rules.choices.join(", ")}`)
  }
  // only safe patterns are stored (`checkedRules`)
  if (rules.pattern && !new RegExp(`^(?:${rules.pattern})$`, "u").test(value)) {
    return refuse("does not have the required form")
  }
  if (type === "email" && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value)) {
    return refuse("must be an e-mail address")
  }
  return value
}

function number(raw: unknown, { type, rules }: Rule): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return refuse("must be a number")
  if (type === "integer" && !Number.isSafeInteger(raw)) return refuse("must be a whole number")
  if (rules.precision !== undefined && Number(raw.toFixed(rules.precision)) !== raw) {
    return refuse(`must have at most ${rules.precision} decimals`)
  }
  const min = rules.min ?? (type === "rating" ? 1 : undefined)
  const max = rules.max ?? (type === "rating" ? 5 : undefined)
  if (min !== undefined && raw < min) return refuse(`must be ${min} or more`)
  if (max !== undefined && raw > max) return refuse(`must be ${max} or less`)
  return raw
}

function measure(raw: unknown, rule: Rule, units: readonly string[]) {
  const { value, unit } = (raw ?? {}) as { value?: unknown; unit?: unknown }
  if (typeof unit !== "string" || !units.includes(unit)) {
    return refuse(`needs a unit: ${units.join(", ")}`)
  }
  const amount = number(value, rule)
  if (amount < 0 && !SIGNED_MEASURES.has(rule.rules.measure ?? ""))
    return refuse("must be 0 or more")
  return { value: amount, unit }
}

function day(raw: unknown): string {
  const value = String(raw)
  const time = Date.parse(`${value}T00:00:00Z`)
  // `2026-02-31` parses as March; the round trip catches it.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(time)) return refuse("must be a date")
  if (new Date(time).toISOString().slice(0, 10) !== value) return refuse("must be a date")
  return value
}

/** `time` is the value in epoch milliseconds. */
function inTime<T>(value: T, time: number, { min, max }: Rule["rules"]): T {
  const shown = (limit: number) => new Date(limit).toISOString().slice(0, 10)
  if (min !== undefined && time < min) return refuse(`must be ${shown(min)} or later`)
  if (max !== undefined && time > max) return refuse(`must be ${shown(max)} or earlier`)
  return value
}

function money(raw: unknown, rule: Rule) {
  const { amount, currency } = (raw ?? {}) as { amount?: unknown; currency?: unknown }
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    return refuse("needs a currency such as USD")
  }
  if (!Number.isSafeInteger(amount) || Number(amount) < 0) {
    return refuse("needs an amount in the smallest unit of its currency")
  }
  return { amount: number(amount, { ...rule, rules: {} }), currency }
}

function language(raw: unknown): string {
  try {
    return Intl.getCanonicalLocales(String(raw))[0] ?? refuse("must be a language code")
  } catch {
    return refuse("must be a language code such as en")
  }
}

function one(raw: unknown, rule: Rule): unknown {
  switch (rule.type) {
    case "text":
    case "multiline":
    case "richText":
    case "email":
    case "id":
      return text(raw, rule)
    case "integer":
    case "decimal":
    case "rating":
      return number(raw, rule)
    case "weight":
    case "dimension":
    case "volume":
    case "measurement":
      return measure(raw, rule, unitsOf(rule.type, rule.rules.measure) ?? [])
    case "money":
      return money(raw, rule)
    case "language":
      return raw === "" ? null : language(raw)
    case "json":
      if (typeof raw !== "object") return refuse('must be JSON, such as {"a": 1}')
      return JSON.stringify(raw).length <= MAX_TEXT
        ? raw
        : refuse(`must be at most ${MAX_TEXT} characters`)
    case "reference":
      return typeof raw === "string" && raw.length <= 64
        ? raw || null
        : refuse("must be the id of a record")
    case "boolean":
      return typeof raw === "boolean" ? raw : refuse("must be yes or no")
    case "date":
      return raw === "" ? null : inTime(day(raw), Date.parse(`${raw}T00:00:00Z`), rule.rules)
    case "dateTime":
      // UTC epoch milliseconds, like every other time in the API
      return Number.isSafeInteger(raw)
        ? inTime(raw, raw as number, rule.rules)
        : refuse("must be a time")
    case "url":
      return raw === "" ? null : webAddress(raw, rule.rules.domains)
    case "link":
      return webLink(raw, rule.rules.domains)
    case "color":
      if (raw === "") return null
      return /^#[0-9a-f]{6}$/i.test(String(raw)) ? raw : refuse("must be a color such as #1A2B3C")
  }
}

function plain(raw: unknown, rule: Rule): unknown {
  if (raw === null || raw === undefined) return null
  if (!rule.list) return one(raw, rule)
  if (!Array.isArray(raw)) return refuse("must be a list")
  if (raw.length > MAX_LIST) return refuse(`must have at most ${MAX_LIST} entries`)
  const items = raw.map((item) => one(item, rule)).filter((item) => item !== null)
  const { fewest = 0, most = MAX_LIST } = rule.rules
  if (items.length > most) return refuse(`must have at most ${most} entries`)
  // an empty list is a field that is not filled in
  if (items.length > 0 && items.length < fewest) {
    return refuse(`must have at least ${fewest} entries`)
  }
  return items.length > 0 ? items : null
}

/** The value as it is stored, `null` for an empty one, or why it is refused. */
export function parseFieldValue(
  rule: Rule,
  raw: unknown,
): { ok: true; value: unknown } | { ok: false; reason: string } {
  try {
    if (!rule.translated || raw === null || raw === undefined) {
      return { ok: true, value: plain(raw, rule) }
    }
    if (typeof raw !== "object" || Array.isArray(raw)) {
      return refuse('must be given per language, such as {"en": "…"}')
    }
    const byLang = Object.entries(raw).flatMap(([lang, value]) => {
      const parsed = plain(value, rule)
      return parsed === null ? [] : [[lang, parsed] as const]
    })
    return { ok: true, value: byLang.length > 0 ? Object.fromEntries(byLang) : null }
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, reason: error.message }
    throw error
  }
}
