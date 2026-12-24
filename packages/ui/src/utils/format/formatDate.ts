import { getLocale } from "../../paraglide/runtime.js"

const DEFAULT_OPTIONS: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }

/** Formats an epoch-millisecond timestamp, defaulting to a medium date and a short time. */
export function formatDate(
  ms: number,
  locale: string = getLocale(),
  options: Intl.DateTimeFormatOptions = DEFAULT_OPTIONS,
): string {
  return new Intl.DateTimeFormat(locale, options).format(new Date(ms))
}
