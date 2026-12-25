import { LOCALES } from "@openmers/contract"
import { useQuery } from "@tanstack/react-query"
import { getLocale, type Locale, setLocale } from "../paraglide/runtime.js"
import { meQuery } from "./session"

const names = new Intl.DisplayNames([getLocale()], { type: "language" })

/** `tr` → `Turkish`; an unknown code is shown as it is. */
export function languageName(code: string): string {
  try {
    return names.of(code) ?? code
  } catch {
    return code
  }
}

/** `tr` → `Türkçe`: how its own speakers call a language. */
export function ownLanguageName(code: string): string {
  const name = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code
  return name.charAt(0).toLocaleUpperCase(code) + name.slice(1)
}

/** Openmers has its own texts (buttons, mails) in it; in any other language those are English. */
export function hasOwnTexts(code: string): boolean {
  return LOCALES.some((lang) => lang === code.toLowerCase().split("-")[0])
}

/** Shows the panel in another language; every text is read anew, so the page starts over. */
export function showPanelIn(lang: Locale): void {
  if (lang === getLocale()) return
  void setLocale(lang, { reload: false })
  // The panel may run in a frame beside the agent chat; both change together.
  const page = window.top ?? window
  page.location.reload()
}

/** Languages content is written in: the channel's default first, then every other one in use. */
export function useShopLanguages(): string[] {
  const { data } = useQuery(meQuery())
  return data?.languages ?? ["en"]
}

/** Every offered language in the shop's order, then stored ones it no longer offers; none is dropped. */
export function mergeLangs(
  existing: readonly { lang: string }[],
  languages: readonly string[],
): string[] {
  const all = [...languages, ...existing.map((item) => item.lang)].map((lang) => lang.trim())
  return [...new Set(all)].filter((lang) => lang !== "")
}

const isBlank = <T extends { lang: string }>({ lang: _, ...fields }: T) =>
  Object.values(fields).every((value) => typeof value !== "string" || value.trim() === "")

/**
 * An untouched, never stored language is left out, so nobody has to translate to save. With nothing
 * written at all the first one stays and fails the required-title rule.
 */
export function filledTranslations<T extends { lang: string }>(
  items: readonly T[],
  stored: readonly { lang: string }[] = [],
): T[] {
  const kept = items.filter(
    (item) => stored.some((entry) => entry.lang === item.lang) || !isBlank(item),
  )
  return kept.length > 0 ? kept : items.slice(0, 1)
}

/** Tab to open with: the shop's main language when it has text, else the first that does. */
export function firstLanguage(
  items: readonly { lang: string }[],
  languages: readonly string[],
): string {
  const written = items.filter((item) => !isBlank(item)).map((item) => item.lang)
  return languages.find((lang) => written.includes(lang)) ?? written[0] ?? items[0]?.lang ?? "en"
}

/** The entry a record is called by: in the shop's main language when it is written there. */
export function mainTranslation<T extends { lang: string }>(
  items: readonly T[],
  languages: readonly string[],
): T | undefined {
  const lang = firstLanguage(items, languages)
  return items.find((item) => item.lang === lang)
}

/**
 * The entries to show, each with its place in `items`. Texts in a language the shop took out stay
 * stored, but are shown only when a record has nothing in the shop's own languages.
 */
export function shownTranslations<T extends { lang: string }>(
  items: readonly T[],
  languages: readonly string[],
): (T & { index: number })[] {
  const main = firstLanguage(items, languages)
  return items
    .map((item, index) => ({ ...item, index }))
    .filter(({ lang }) => languages.includes(lang) || lang === main)
}
