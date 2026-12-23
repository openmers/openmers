/** `/apps/<app>[/<path>]`, with a language prefix for all but the shop's own language. */
export function appPagePath(lang: string, defaultLang: string, key: string, path: string): string {
  const prefix = lang.toLowerCase() === defaultLang.toLowerCase() ? "" : `/${lang}`
  return `${prefix}/apps/${key}${path ? `/${path}` : ""}`
}
