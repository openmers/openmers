import { AsyncLocalStorage } from "node:async_hooks"
import { m } from "../paraglide/messages.js"
import { baseLocale, type Locale, locales, overwriteGetLocale } from "../paraglide/runtime.js"

/** The running request's language, set by the middleware; every `m.…()` reads it. */
export const requestLocale = new AsyncLocalStorage<Locale>()
overwriteGetLocale(() => requestLocale.getStore() ?? baseLocale)

/** The language theme texts are shown in: `tr-TR` reads `tr`, one without a message file reads English. */
export function localeOf(lang: string): Locale {
  const base = lang.toLowerCase().split("-")[0]
  return locales.find((locale) => locale === base) ?? baseLocale
}

/** `rtl` for a language written from right to left. */
export function directionOf(lang: string): "ltr" | "rtl" {
  return /^(ar|dv|fa|he|ku-arab|ps|sd|ug|ur|yi)\b/i.test(lang) ? "rtl" : "ltr"
}

const byEnglish = new Map(
  Object.values(m as unknown as Record<string, (inputs: object, options?: object) => string>).map(
    (message) => [message({}, { locale: baseLocale }), message],
  ),
)

/** For a text that arrives in English, such as the API's: in the page's language when we know it. */
export function t(text: string | null | undefined): string {
  return text ? (byEnglish.get(text)?.({}) ?? text) : ""
}

/** Language of a page address: its first segment when the channel has that language, else the default. */
export function pageLang(
  pathname: string,
  info: { defaultLang: string; langs: readonly string[] } | null,
): string {
  const first = pathname.split("/")[1]?.toLowerCase()
  return info?.langs.find((lang) => lang.toLowerCase() === first) ?? info?.defaultLang ?? "en"
}
