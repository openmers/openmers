/** Wording of a ready sales tool. */
export type Texts = readonly [en: string, tr: string, ar: string]

const LANGS = ["en", "tr", "ar"]

/** In the shop's language; English where there is no wording. */
export const say = (lang: string, texts: Texts): string =>
  texts[Math.max(0, LANGS.indexOf(lang.slice(0, 2)))] ?? texts[0]
