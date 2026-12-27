import { m } from "../paraglide/messages.js"

export type PersonalizationLine = {
  /** What the product calls the field, else its key. */
  label: string
  text: string
  /** Short-lived signed URL of the uploaded image; `null` for text values or a missing link. */
  imageUrl: string | null
}

// An image field stores the media id of the upload; the shopper never needs to read it.
const MEDIA_ID = /^med_[0-9A-Z]{10,}$/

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
      text: value === true ? m.yes() : mediaId ? m.image_attached() : String(value),
      imageUrl: mediaId ? (images[key] ?? null) : null,
    }
  })
}
