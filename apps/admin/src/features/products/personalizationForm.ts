// Editor model for a product's `personalization` definition (05-sepet §1.1). The API stores the
// definition as JSON; this module maps it to flat form rows and merges edits back without dropping
// server-only properties (pattern, per-language labels, image limits, ...).

import { m } from "../../paraglide/messages.js"
import { patternProblem } from "./personalizationPattern"
import {
  type SurchargeValues,
  surchargeProblem,
  toSurcharge,
  toSurchargeRules,
} from "./personalizationSurcharge"

export const PERSONALIZATION_TYPES = ["text", "select", "image", "boolean"] as const
export type PersonalizationFieldType = (typeof PERSONALIZATION_TYPES)[number]

export const personalizationTypeLabel: Record<PersonalizationFieldType, string> = {
  text: m.text(),
  select: m.select_2(),
  image: m.image(),
  boolean: m.checkbox(),
}

let nextId = 0

function newId(): string {
  nextId += 1
  return `personalization-field-${nextId}`
}

export type PersonalizationFieldValues = {
  /** Stable React key for this editor row; never sent to the server. */
  id: string
  key: string
  label: string
  type: PersonalizationFieldType
  required: boolean
  /** Text field only; kept as a string for the input element. */
  maxLength: string
  multiline: boolean
  /** Select field only; comma-separated for the input element. */
  options: string
  surcharge: SurchargeValues
  /** Original server object, so unknown properties survive a save. */
  source: unknown
}

export type PersonalizationValues = {
  enabled: boolean
  fields: PersonalizationFieldValues[]
}

const KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/
const MAX_FIELDS = 10
const MAX_OPTIONS = 50

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isFieldType(value: unknown): value is PersonalizationFieldType {
  return PERSONALIZATION_TYPES.includes(value as PersonalizationFieldType)
}

function labelText(raw: unknown, lang: string): string | undefined {
  if (typeof raw === "string") return raw
  if (!isRecord(raw)) return undefined
  const localized = raw[lang]
  if (typeof localized === "string") return localized
  return Object.values(raw).find((value): value is string => typeof value === "string")
}

export function emptyPersonalizationField(): PersonalizationFieldValues {
  return {
    id: newId(),
    key: "",
    label: "",
    type: "text",
    required: false,
    maxLength: "250",
    multiline: false,
    options: "",
    surcharge: { kind: "none" },
    source: null,
  }
}

/** Stored definition → editable rows. A malformed or disabled definition starts disabled/empty. */
export function toPersonalizationValues(raw: unknown, lang = "en"): PersonalizationValues {
  if (!isRecord(raw) || raw.enabled !== true || !Array.isArray(raw.fields)) {
    return { enabled: false, fields: [] }
  }
  return {
    enabled: true,
    fields: raw.fields.filter(isRecord).map((field) => ({
      id: newId(),
      key: typeof field.key === "string" ? field.key : "",
      label: labelText(field.label, lang) ?? "",
      type: isFieldType(field.type) ? field.type : "text",
      required: field.required === true,
      maxLength: String(typeof field.maxLength === "number" ? field.maxLength : 250),
      multiline: field.multiline === true,
      options: Array.isArray(field.options)
        ? field.options.filter((option): option is string => typeof option === "string").join(", ")
        : "",
      surcharge: toSurcharge(raw.surcharge, field.key),
      source: field,
    })),
  }
}

export function splitOptions(value: string): string[] {
  return value
    .split(",")
    .map((option) => option.trim())
    .filter((option) => option !== "")
}

function buildField(row: PersonalizationFieldValues, lang: string): Record<string, unknown> {
  const original = isRecord(row.source) ? row.source : {}
  const field: Record<string, unknown> = {
    ...original,
    key: row.key.trim(),
    required: row.required,
    type: row.type,
  }

  const originalLabel = labelText(original.label, lang)
  if (originalLabel !== undefined && originalLabel === row.label) {
    // Keep the server's value as-is (it may be a per-language object).
  } else if (row.label.trim() === "") {
    delete field.label
  } else if (isRecord(original.label)) {
    field.label = { ...original.label, [lang]: row.label }
  } else {
    field.label = row.label
  }

  if (row.type === "text") {
    const parsed = Number.parseInt(row.maxLength, 10)
    field.maxLength = Number.isFinite(parsed) ? Math.min(1000, Math.max(1, parsed)) : 250
    field.multiline = row.multiline
  } else {
    delete field.maxLength
    delete field.multiline
    delete field.pattern
  }

  if (row.type === "select") {
    field.options = splitOptions(row.options)
  } else {
    delete field.options
  }
  if (row.type !== "image") {
    delete field.maxBytes
    delete field.mime
  }
  if (typeof field.customizesGoods !== "boolean") {
    field.customizesGoods = row.type !== "boolean"
  }
  return field
}

/**
 * Editable rows → stored definition. Unknown top-level properties and each
 * field's unknown properties are carried over; turning the feature off clears the definition.
 */
export function toPersonalizationPatch(
  value: PersonalizationValues,
  base: unknown,
  lang = "en",
): Record<string, unknown> {
  if (!value.enabled) return { enabled: false }
  const definition = isRecord(base) ? base : {}
  return {
    ...definition,
    enabled: true,
    fields: value.fields.map((row) => buildField(row, lang)),
    surcharge: value.fields.flatMap((row) => toSurchargeRules(row.surcharge, row.key.trim())),
  }
}

/** True when saving would change the stored definition; skips writing `{ enabled: false }` onto `null`. */
export function personalizationChanged(value: PersonalizationValues, base: unknown): boolean {
  if (value.enabled) return true
  return base !== null && base !== undefined
}

/** Client-side mirror of the stored schema; the first problem is shown under the section. */
export function personalizationError(value: PersonalizationValues): string | null {
  if (!value.enabled) return null
  if (value.fields.length === 0) return m.add_at_least_one_field()
  if (value.fields.length > MAX_FIELDS) return m.at_most_fields_are_allowed({ max: MAX_FIELDS })

  const keys = new Set<string>()
  for (const [index, row] of value.fields.entries()) {
    const position = index + 1
    const key = row.key.trim()
    if (!KEY_PATTERN.test(key)) {
      return m.field_key_must_match({ position, source: KEY_PATTERN.source })
    }
    if (keys.has(key)) return m.field_keys_must_be_unique({ position })
    keys.add(key)
    const extra = surchargeProblem(row.surcharge, position)
    if (extra) return extra

    if (row.type === "select") {
      const options = splitOptions(row.options)
      if (options.length === 0) return m.field_add_at_least_one_option({ position })
      if (options.length > MAX_OPTIONS)
        return m.field_at_most_options({ position, max: MAX_OPTIONS })
    }
    if (row.type === "text") {
      const maxLength = Number.parseInt(row.maxLength, 10)
      if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 1000) {
        return m.field_max_length_must_be_between_1_and({ position })
      }
      const source = isRecord(row.source) ? row.source : {}
      if (typeof source.pattern === "string") {
        const problem = patternProblem(source.pattern)
        if (problem) return m.field_3({ position, problem })
      }
    }
  }
  return null
}
