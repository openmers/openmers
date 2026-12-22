// Localized country labels for the address forms.
import { COUNTRY_CODES } from "@openmers/contract/countries"

export type CountryOption = { code: string; name: string }

/** Use `lang` only when the runtime supports it; malformed or unknown tags fall back to English. */
function safeLocale(lang: string): string {
  try {
    return Intl.DisplayNames.supportedLocalesOf([lang]).length > 0 ? lang : "en"
  } catch {
    return "en"
  }
}

/** Country codes with names in the page language, sorted by localized name. */
export function countryOptions(lang: string): CountryOption[] {
  const locale = safeLocale(lang)
  const display = new Intl.DisplayNames([locale], { type: "region" })
  const collator = new Intl.Collator(locale)
  return COUNTRY_CODES.map((code) => ({ code, name: display.of(code) ?? code })).sort((a, b) =>
    collator.compare(a.name, b.name),
  )
}
