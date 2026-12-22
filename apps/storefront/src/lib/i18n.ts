import { AsyncLocalStorage } from "node:async_hooks"
import tr from "../themes/default/locales/tr.json"

export type Translate = (
  text: string | null | undefined,
  values?: Record<string, string | number>,
) => string

/** English is the source text and the key; a language file holds the rest. A missing key stays English. */
const LOCALES: Record<string, Record<string, string>> = { tr }

/** `t("Order {number}", { number })` in the given language (`tr` also serves `tr-TR`). */
export function translator(lang: string): Translate {
  const texts = LOCALES[lang.toLowerCase().split("-")[0] ?? ""] ?? {}
  return (text, values = {}) => {
    if (!text) return ""
    const found = Object.hasOwn(texts, text) ? (texts[text] ?? text) : text
    return found.replace(/\{(\w+)\}/g, (hole, name: string) =>
      Object.hasOwn(values, name) ? String(values[name]) : hole,
    )
  }
}

/** Language of a page address: its first segment when the channel has that language, else the default. */
export function pageLang(
  pathname: string,
  info: { defaultLang: string; langs: readonly string[] } | null,
): string {
  const first = pathname.split("/")[1]?.toLowerCase()
  return info?.langs.find((lang) => lang.toLowerCase() === first) ?? info?.defaultLang ?? "en"
}

/** The running request's translator, set by the middleware; templates read the same one from `Astro.locals.t`. */
export const requestTranslator = new AsyncLocalStorage<Translate>()
const english = translator("en")

export const t: Translate = (text, values) =>
  (requestTranslator.getStore() ?? english)(text, values)
