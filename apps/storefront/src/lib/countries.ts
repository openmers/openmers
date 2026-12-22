// Localized country labels for the address forms.
import { COUNTRY_CODES } from "@openmers/contract/countries"

/** Countries whose postal addresses name a state, province or prefecture. */
export const COUNTRIES_WITH_REGIONS: ReadonlySet<string> = new Set(
  "AE AR AU BR CA CL CN CO EG ES HK ID IE IN IT JP KR KW MX MY NG NZ PA PE PH PT RO RU TH UA US UY VE ZA".split(
    " ",
  ),
)

export type CountryOption = { code: string; name: string }

/** Use `lang` only when the runtime supports it; malformed or unknown tags fall back to English. */
function safeLocale(lang: string): string {
  try {
    return Intl.DisplayNames.supportedLocalesOf([lang]).length > 0 ? lang : "en"
  } catch {
    return "en"
  }
}

/** Country codes (all, or only the given ones) named in the page language, sorted by that name. */
export function countryOptions(
  lang: string,
  only: readonly string[] | null = null,
): CountryOption[] {
  const locale = safeLocale(lang)
  const display = new Intl.DisplayNames([locale], { type: "region" })
  const collator = new Intl.Collator(locale)
  return (only ?? COUNTRY_CODES)
    .map((code) => ({ code, name: display.of(code) ?? code }))
    .sort((a, b) => collator.compare(a.name, b.name))
}
