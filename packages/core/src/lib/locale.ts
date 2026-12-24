import { baseLocale, type Locale, locales } from "../paraglide/runtime.js"

export { type Locale, locales } from "../paraglide/runtime.js"

/** The language we have texts in for a stored one: `tr-TR` reads `tr`, an unknown one English. */
export function localeOf(lang: unknown): Locale {
  const base = typeof lang === "string" ? lang.toLowerCase().split("-")[0] : ""
  return locales.find((locale) => locale === base) ?? baseLocale
}

/** `rtl` for a language written from right to left. */
export const directionOf = (lang: string): "ltr" | "rtl" =>
  /^(ar|dv|fa|he|ku-arab|ps|sd|ug|ur|yi)\b/i.test(lang) ? "rtl" : "ltr"

/** What `write` makes of one language, for every language we have messages in. */
export function inEveryLanguage<T>(write: (t: { locale: Locale }) => T): Record<Locale, T> {
  return Object.fromEntries(locales.map((locale) => [locale, write({ locale })])) as Record<
    Locale,
    T
  >
}
