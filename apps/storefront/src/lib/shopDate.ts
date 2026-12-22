import { requestTimezone } from "./requestHost"

/** A moment in the page language and the shop's time zone (UTC outside a page request). */
export function formatShopDate(
  lang: string,
  options: Intl.DateTimeFormatOptions,
  milliseconds: number,
): string {
  const base = { ...options, timeZone: requestTimezone.getStore() ?? "UTC" }
  let locale = lang
  try {
    new Intl.DateTimeFormat(lang, base)
  } catch {
    locale = "en-US"
  }
  return new Intl.DateTimeFormat(locale, base).format(milliseconds)
}
