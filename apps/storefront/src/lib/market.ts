import { type ChannelInfo, createShopApi, getChannelInfo } from "./api"
import { isUnknownShop } from "./errorAnswer"
import { pageLang } from "./i18n"
import { type Alternate, buildPath, parsePath } from "./routes"

export const MARKET_COOKIE = "om_market"

export type MarketInfo = NonNullable<ChannelInfo["markets"]>[number]

export function marketCookie(request: Request): string | null {
  const header = request.headers.get("cookie")
  if (!header) return null
  for (const pair of header.split(";")) {
    const at = pair.indexOf("=")
    if (at < 0) continue
    if (pair.slice(0, at).trim() === MARKET_COOKIE) {
      try {
        return decodeURIComponent(pair.slice(at + 1).trim())
      } catch {
        return null
      }
    }
  }
  return null
}

export function activeMarket(info: ChannelInfo | null, id: string | null): MarketInfo | null {
  if (!info || !id) return null
  return (info.markets ?? []).find((market) => market.id === id) ?? null
}

/**
 * The market a page is shown in: the picked one, else the first market of a page language the shop
 * does not default to. A page in the default language keeps the shop's own currency.
 */
export function pageMarket(
  info: ChannelInfo | null,
  pickedId: string | null,
  lang: string,
): MarketInfo | null {
  const picked = activeMarket(info, pickedId)
  if (picked || !info || lang.toLowerCase() === info.defaultLang.toLowerCase()) return picked
  return (
    (info.markets ?? []).find((market) => market.lang.toLowerCase() === lang.toLowerCase()) ?? null
  )
}

/** Resolve the visitor's channel and market (best effort: a failed lookup leaves defaults). */
export async function resolveMarket(request: Request): Promise<{
  info: ChannelInfo | null
  market: MarketInfo | null
}> {
  const info = await getChannelInfo(createShopApi()).catch((error) => {
    if (isUnknownShop(error)) throw error
    return null
  })
  const lang = pageLang(new URL(request.url).pathname, info)
  return { info, market: pageMarket(info, marketCookie(request), lang) }
}

/** Collapse leading slashes of a site-relative path into one; empty becomes `/`. */
export function localPath(path: string): string {
  return `/${path.replace(/^\/+/, "")}`
}

/** Language-prefixed path of the same page for a market, or null when the path is unknown. */
export function pathInMarket(url: URL, info: ChannelInfo, market: MarketInfo): string | null {
  const parsed = parsePath(url.pathname, { defaultLang: info.defaultLang, langs: info.langs })
  if (!parsed || "redirect" in parsed) return null
  const next = new URL(url.toString())
  next.searchParams.delete("om_market")
  const path = buildPath({ ...parsed, lang: market.lang }, info.defaultLang)
  return `${path}${next.search}`
}

/**
 * Market switch link: the page's own translation in the market's language when there is one (its
 * slug may differ), else the current path; the middleware turns it into the market's path.
 */
export function marketSwitchHref(
  pathname: string,
  alternates: readonly Alternate[],
  market: Pick<MarketInfo, "id" | "lang">,
): string {
  const lang = market.lang.toLowerCase()
  const path = alternates.find((a) => a.lang.toLowerCase() === lang)?.path ?? pathname
  return `${path}?om_market=${encodeURIComponent(market.id)}`
}

export function marketCookieHeader(id: string): string {
  return `${MARKET_COOKIE}=${encodeURIComponent(id)}; Path=/; Max-Age=31536000; SameSite=Lax`
}

/** Prices the visitor's cart in the market they just picked; a failure leaves the cart as it was. */
export async function moveCart(request: Request): Promise<void> {
  if (!/(?:^|;\s*)om_c=/.test(request.headers.get("cookie") ?? "")) return
  await createShopApi()
    .cart.followMarket()
    .catch(() => undefined)
}
