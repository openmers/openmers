import type { ChannelInfo } from "./api"

/** Pages of the shop as a whole; every other page lives under `pages/[lang]`. */
const WITHOUT_LANG =
  /^\/(unsubscribe|confirm-email|store-closed|visit|offer-event|offer-signup|app-(?:code|run|items|add)|404|(?:s|discount)\/[^/]+)$/

/**
 * Where Astro finds the page of an address. The default language, which each shop picks itself, has no
 * prefix in the address, so its prefix is added here and Astro's own i18n knows the language of the page.
 */
export function pageOf(pathname: string, info: ChannelInfo | null): string | null {
  if (WITHOUT_LANG.test(pathname) || /\.[a-z]+$/i.test(pathname)) return null
  const first = pathname.split("/")[1]?.toLowerCase()
  if (info?.langs.some((lang) => lang.toLowerCase() === first)) return null
  return `/${info?.defaultLang ?? "en"}${pathname === "/" ? "" : pathname}`
}

type Context = {
  url: URL
  params: Record<string, string | undefined>
  originPathname?: string
}

/** The address the visitor sees, not the page it was rewritten to. */
export const visiblePath = ({ originPathname, url }: Pick<Context, "url" | "originPathname">) =>
  originPathname ?? url.pathname

/** The language written in the address; undefined for the default one, which is not written. */
export function langInPath(context: Pick<Context, "params" | "originPathname">) {
  const { lang } = context.params
  const first = (context.originPathname ?? `/${lang}`).split("/")[1]
  return first?.toLowerCase() === lang?.toLowerCase() ? lang : undefined
}
