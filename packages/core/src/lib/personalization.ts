import { type SQL, type SQLWrapper, sql } from "drizzle-orm"
import { m } from "../paraglide/messages.js"
import { localeOf } from "./locale"

/** What a buyer filled in, ready to print. */
export type PersonalizationRow = { label: string; value: string }

/** An uploaded image is stored as its media id, which nobody outside the shop can use. */
const MEDIA_ID = /^med_[0-9A-Z]{10,}$/

/**
 * What the product of this variant calls its fields now, as JSON: field key → label. A field taken
 * off the product since is missing, its key stands in for it.
 */
export const personalizationLabelsSql = (variantId: SQLWrapper) =>
  sql<string>`(SELECT json_group_object(json_extract(f."value", '$.key'), json_extract(f."value", '$.label'))
    FROM "product_variants" pv JOIN "products" pp ON pp."id" = pv."product_id",
      json_each(coalesce(pv."personalization", pp."personalization"), '$.fields') f
    WHERE pv."id" = ${variantId} AND json_extract(f."value", '$.label') IS NOT NULL)` as SQL<string>

/** Those labels in one language; one written per language falls back to the first of them. */
export function personalizationLabels(stored: unknown, lang: string): Record<string, string> {
  if (typeof stored !== "string") return {}
  const labels = JSON.parse(stored) as Record<string, string | Record<string, string>>
  return Object.fromEntries(
    Object.entries(labels).flatMap(([key, label]) => {
      const text = typeof label === "string" ? label : (label[lang] ?? Object.values(label)[0])
      return text ? [[key, text]] : []
    }),
  )
}

/** `2026-05-01` and `2026-05-01T09:30`, as a date field sends them. */
const DAY = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/

/** A date an answer holds, written out in the order's language. */
function dateText(value: string, lang: string): string {
  const time = Date.parse(value.includes("T") ? `${value}Z` : `${value}T00:00:00Z`)
  if (Number.isNaN(time)) return value
  return new Intl.DateTimeFormat(localeOf(lang), {
    dateStyle: "long",
    ...(value.includes("T") ? { timeStyle: "short" as const } : {}),
    timeZone: "UTC",
  }).format(time)
}

/** Stored values → printable rows, in the language of the order. */
export function personalizationRows(
  values: Record<string, unknown> | null | undefined,
  labels: Record<string, string>,
  lang: string,
  translate = (text: string) => text,
): PersonalizationRow[] {
  const t = { locale: localeOf(lang) }
  const filled = Object.entries(values ?? {}).filter(([, value]) => value != null && value !== "")
  return filled.map(([key, value]) => ({
    label: translate(labels[key] ?? key),
    value:
      value === true
        ? m.yes({}, t)
        : MEDIA_ID.test(String(value))
          ? m.image_attached({}, t)
          : DAY.test(String(value))
            ? dateText(String(value), lang)
            : translate(String(value)),
  }))
}
