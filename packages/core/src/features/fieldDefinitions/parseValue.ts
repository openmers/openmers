import { sanitizeHtml } from "../../lib/sanitize"
import { FIELD_UNITS, type FieldDefinition } from "./types"

/** Texts of one value; a rich text or a long note stays well inside the record's size limit. */
const MAX_TEXT = 10_000
const MAX_LIST = 100

type Rule = Pick<FieldDefinition, "type" | "list" | "translated" | "rules">

class Invalid extends Error {}

const refuse = (message: string): never => {
  throw new Invalid(message)
}

function text(raw: unknown, { type, rules }: Rule): string | null {
  if (typeof raw !== "string") return refuse("must be a text")
  const value = type === "richText" ? sanitizeHtml(raw).trim() : raw.trim()
  if (value === "") return null
  if (type === "text" && value.includes("\n")) return refuse("must be a single line")
  if (value.length > (rules.max ?? MAX_TEXT)) {
    return refuse(`must be at most ${rules.max ?? MAX_TEXT} characters`)
  }
  if (rules.min !== undefined && value.length < rules.min) {
    return refuse(`must be at least ${rules.min} characters`)
  }
  if (rules.choices?.length && !rules.choices.includes(value)) {
    return refuse(`must be one of: ${rules.choices.join(", ")}`)
  }
  return value
}

function number(raw: unknown, { type, rules }: Rule): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return refuse("must be a number")
  if (type === "integer" && !Number.isSafeInteger(raw)) return refuse("must be a whole number")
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
  if (amount < 0) return refuse("must be 0 or more")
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

function webAddress(raw: unknown): string {
  const value = String(raw).trim()
  if (value.length > 2000 || !URL.canParse(value)) return refuse("must be a full web address")
  if (!["http:", "https:", "mailto:", "tel:"].includes(new URL(value).protocol)) {
    return refuse("must be a full web address")
  }
  return value
}

function one(raw: unknown, rule: Rule): unknown {
  switch (rule.type) {
    case "text":
    case "multiline":
    case "richText":
      return text(raw, rule)
    case "integer":
    case "decimal":
    case "rating":
      return number(raw, rule)
    case "weight":
    case "dimension":
    case "volume":
      return measure(raw, rule, FIELD_UNITS[rule.type])
    case "reference":
      return typeof raw === "string" && raw.length <= 64
        ? raw || null
        : refuse("must be the id of a record")
    case "boolean":
      return typeof raw === "boolean" ? raw : refuse("must be yes or no")
    case "date":
      return raw === "" ? null : day(raw)
    case "dateTime":
      // UTC epoch milliseconds, like every other time in the API
      return Number.isSafeInteger(raw) ? raw : refuse("must be a time")
    case "url":
      return raw === "" ? null : webAddress(raw)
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
