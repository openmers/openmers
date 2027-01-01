import { m } from "../paraglide/messages.js"
import { getLocale } from "../paraglide/runtime.js"

export type PersonalizationLine = {
  /** What the product calls the field, else its key. */
  label: string
  text: string
  /** Short-lived signed URL of the uploaded image; `null` for text values or a missing link. */
  imageUrl: string | null
}

// An image field stores the media id of the upload; the shopper never needs to read it.
const MEDIA_ID = /^med_[0-9A-Z]{10,}$/

// `2026-05-01` and `2026-05-01T09:30`, as a date field sends them.
const DAY = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/

function answerText(value: string): string {
  const time = DAY.test(value) ? Date.parse(value.includes("T") ? `${value}Z` : value) : Number.NaN
  if (Number.isNaN(time)) return value
  return new Intl.DateTimeFormat(getLocale(), {
    dateStyle: "long",
    ...(value.includes("T") ? { timeStyle: "short" as const } : {}),
    timeZone: "UTC",
  }).format(time)
}

/**
 * Stored personalization values → printable `label: value` rows. Booleans read as "Yes", other
 * values as their string form. An image value (a media id) carries the signed link from `images`
 * so the templates can show a thumbnail. `null`/missing values give an empty list.
 */
export function personalizationLines(
  values: Record<string, unknown> | null | undefined,
  images: Record<string, string> = {},
  labels: Record<string, string> = {},
): PersonalizationLine[] {
  return Object.entries(values ?? {}).map(([key, value]) => {
    const mediaId = typeof value === "string" && MEDIA_ID.test(value)
    return {
      label: labels[key] ?? key,
      text: value === true ? m.yes() : mediaId ? m.image_attached() : answerText(String(value)),
      imageUrl: mediaId ? (images[key] ?? null) : null,
    }
  })
}
