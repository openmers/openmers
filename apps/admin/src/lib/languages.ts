import { useQuery } from "@tanstack/react-query"
import { meQuery } from "./session"

const names = new Intl.DisplayNames(["en"], { type: "language" })

/** `tr` → `Turkish`; an unknown code is shown as it is. */
export function languageName(code: string): string {
  try {
    return names.of(code) ?? code
  } catch {
    return code
  }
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
