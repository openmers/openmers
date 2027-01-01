import type { FieldDefinition, FieldType } from "./types"

/** A custom field as the shop shows it. */
export type ShownField = {
  key: string
  name: string
  type: FieldType
  value: unknown
  to?: string
  /** The highest rating when it is not five. */
  outOf?: number
}

/** The public fields that have a value, in the shop's order, in one language. */
export function shownFields(
  definitions: readonly FieldDefinition[],
  values: Readonly<Record<string, unknown>> | null,
  lang: string,
  defaultLang: string,
): ShownField[] {
  if (!values) return []
  return definitions.flatMap((definition) => {
    const { key, type, translated, labels } = definition
    const stored = values[key]
    if (!definition.public || stored === undefined || stored === null) return []
    const byLang = translated ? (stored as Record<string, unknown>) : null
    const value = byLang ? (byLang[lang] ?? byLang[defaultLang]) : stored
    if (value === undefined) return []
    const { to, max } = definition.rules
    const name = labels[lang] ?? labels[defaultLang] ?? definition.name
    return [
      {
        key,
        name,
        type,
        value,
        ...(to ? { to } : {}),
        ...(type === "rating" && max ? { outOf: max } : {}),
      },
    ]
  })
}
