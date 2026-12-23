import type { AstroGlobal } from "astro"
import { getChannelInfo } from "./api"
import { siteOrigin } from "./siteOrigin"

/** `/apps/<app>[/<path>]`, with a language prefix for all but the shop's own language. */
export function appPagePath(lang: string, defaultLang: string, key: string, path: string): string {
  const prefix = lang.toLowerCase() === defaultLang.toLowerCase() ? "" : `/${lang}`
  return `${prefix}/apps/${key}${path ? `/${path}` : ""}`
}

/** A page one of the shop's own apps adds; `null` when no live app has it. */
export async function loadAppPage(astro: Pick<AstroGlobal, "params" | "url" | "request">) {
  const info = await getChannelInfo()
  const { lang: prefix, slug = "" } = astro.params
  const lang = prefix
    ? info.langs.find((known) => known.toLowerCase() === prefix.toLowerCase())
    : info.defaultLang
  if (!lang) return null
  const [key = "", path = "", ...more] = slug.split("/")
  const page = info.apps?.find((app) => app.key === key)?.pages.find((p) => p.path === path)
  if (!page || more.length > 0) return null
  const pathIn = (code: string) => appPagePath(code, info.defaultLang, key, path)
  if (prefix && lang === info.defaultLang) return { redirect: pathIn(lang) + astro.url.search }
  return {
    app: key,
    view: `page:${path}`,
    title: page.title[lang] ?? key,
    lang,
    defaultLang: info.defaultLang,
    languages: info.langs,
    alternates: info.langs.map((code) => ({ lang: code, path: pathIn(code) })),
    canonicalPath: pathIn(lang),
    origin: siteOrigin(astro.request),
    query: Object.fromEntries(astro.url.searchParams),
  }
}
