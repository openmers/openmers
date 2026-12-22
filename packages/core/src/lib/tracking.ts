// A shipment stores the carrier's tracking page as a template, so one pasted link serves every later
// parcel of that carrier.

export const TRACKING_PLACEHOLDER = "{tracking_number}"
const PLACEHOLDERS = [TRACKING_PLACEHOLDER, "{trackingNumber}"]

/** The page of one parcel; a template that needs a number is unusable without it. */
export function trackingUrl(template: string | null, trackingNumber: string | null): string | null {
  if (!template) return null
  if (!PLACEHOLDERS.some((token) => template.includes(token))) return template
  if (!trackingNumber) return null
  return PLACEHOLDERS.reduce(
    (url, token) => url.replaceAll(token, encodeURIComponent(trackingNumber)),
    template,
  )
}

/** The pasted page with this parcel's number taken out. */
export function trackingTemplate(url: string, trackingNumber: string | undefined): string {
  if (!trackingNumber) return url
  return url
    .replaceAll(encodeURIComponent(trackingNumber), TRACKING_PLACEHOLDER)
    .replaceAll(trackingNumber, TRACKING_PLACEHOLDER)
}
