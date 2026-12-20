import { accountPath } from "./accountRoutes"
import type { ChannelInfo } from "./api"
import { checkoutPath } from "./checkoutRoutes"
import { buildPath } from "./routes"

// robots.txt is per channel/domain; the caller passes the request origin. No custom text setting yet.

/** Paths that exist as cart/checkout/account entries; none of them should be indexed. */
export const DISALLOWED_PATHS = ["/cart", "/checkout", "/account"] as const

/** Cart, checkout and account entries in every channel language, localized and language-prefixed. */
export function disallowedPaths(info: Pick<ChannelInfo, "defaultLang" | "langs">): string[] {
  const paths = [info.defaultLang, ...info.langs].flatMap((lang) => [
    buildPath({ lang, section: "cart" }, info.defaultLang),
    checkoutPath(lang, info.defaultLang),
    accountPath(lang, info.defaultLang),
  ])
  return [...new Set(paths)]
}

export function robotsTxt(origin: string, disallow: readonly string[] = DISALLOWED_PATHS): string {
  const base = origin.replace(/\/+$/, "")
  return [
    "User-agent: *",
    "Allow: /",
    ...disallow.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n")
}
