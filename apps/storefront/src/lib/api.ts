import type { CheckoutFields, CustomerEvents } from "@openmers/contract"
import type { AppPlace } from "@openmers/contract/appPlaces"
import { createShopClient, type ShopClient } from "@openmers/contract/client"
import type { ShopAddresses } from "@openmers/contract/shortAddress"
import { apiFetch } from "./apiFetch"
import { requestClient, requestHost, requestMarket } from "./requestHost"

/** Typed Shop API client; the storefront never sees the admin router. */
export type { ShopClient }

export type ChannelInfo = {
  code: string
  name?: string | null
  /** Where the shop ships from (ISO 3166-1 alpha-2). */
  country?: string | null
  type: "b2c" | "b2b" | "hybrid"
  defaultLang: string
  currency?: string
  texts?: Record<string, Record<string, string>>
  langs: string[]
  addresses?: ShopAddresses
  markets?: { id: string; name: string; currency: string; lang: string }[]
  checkoutFields?: CheckoutFields
  customerEvents?: CustomerEvents
  tipPercents?: number[] | null
  timezone?: string
  themeVars?: Record<string, string>
  themeDarkVars?: Record<string, string>
  themeAppearance?: "light" | "dark" | "auto"
  sendsEmail?: boolean
  closed?: { message: string; password: boolean } | null
  apps?: {
    key: string
    pages: { path: string; title: Record<string, string> }[]
    places: AppPlace[]
    version?: number
    loads?: Record<string, string>
  }[]
  mediaOrigin?: string | null
  brand?: {
    logoUrl: string | null
    address: string
    contactEmail: string
    description: Record<string, string>
  }
}

/**
 * Request context the API needs to see the same visitor: the cart cookie, the client IP headers
 * (one rate-limit bucket per visitor) and the scheme (the cookie `Secure` flag). `responseCookies`
 * is a per-request collector the caller copies onto its own response.
 */
export type ShopVisitor = {
  cookie?: string | null
  clientAddress?: string | null
  cfConnectingIp?: string | null
  xRealIp?: string | null
  xForwardedFor?: string | null
  proto?: string | null
  responseCookies?: string[]
}

const origin = process.env.OPENMERS_API_ORIGIN ?? "http://localhost:3000"
// Same name as the API's `CHANNEL_HEADER`; the storefront must not import server-side core.
const channel = process.env.OPENMERS_CHANNEL

function visitorHeaders(visitor: ShopVisitor): Record<string, string> {
  const headers: Record<string, string> = {}
  if (visitor.cookie) headers.cookie = visitor.cookie
  if (visitor.cfConnectingIp) headers["cf-connecting-ip"] = visitor.cfConnectingIp
  if (visitor.xRealIp) headers["x-real-ip"] = visitor.xRealIp
  // Append like any proxy: the API trusts only the last public hop, so a client-sent value loses.
  const chain = [visitor.xForwardedFor, visitor.clientAddress].filter(Boolean).join(", ")
  if (chain) headers["x-forwarded-for"] = chain
  if (visitor.proto) headers["x-forwarded-proto"] = visitor.proto
  return headers
}

/** The `Cookie` header a browser would send after receiving `setCookies`. */
export function withSetCookies(cookie: string | null | undefined, setCookies: string[]): string {
  const jar = new Map<string, string>()
  for (const pair of [...(cookie?.split(";") ?? []), ...setCookies.map((c) => c.split(";")[0])]) {
    const at = pair?.indexOf("=") ?? -1
    if (pair && at > 0) jar.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim())
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ")
}

/**
 * Per-request client. The language header mirrors the API's `x-openmers-lang`; the channel header
 * behaviour is unchanged. Pass a `visitor` only for personalised calls (cart/checkout): catalog
 * reads and `getChannelInfo` stay cookie-less and never cache anything per visitor.
 * `extraHeaders` is read on every request, so a caller can fill it (e.g. `Idempotency-Key`) after
 * the client is created; the checkout form's hidden key lands here.
 */
export function createShopApi(
  lang?: string,
  visitor?: ShopVisitor,
  extraHeaders?: Record<string, string>,
): ShopClient {
  const headers = () => {
    const headers: Record<string, string> = {}
    const host = requestHost.getStore()
    if (host) headers["x-openmers-host"] = host
    if (channel) headers["x-openmers-channel"] = channel
    if (lang) headers["x-openmers-lang"] = lang
    const currency = requestMarket.getStore()?.currency
    if (currency) headers["x-openmers-currency"] = currency
    const client = visitor ?? requestClient.getStore()
    if (client) Object.assign(headers, visitorHeaders(client))
    if (extraHeaders) Object.assign(headers, extraHeaders)
    return headers
  }
  const client = visitor ?? requestClient.getStore()
  const collect = client?.responseCookies
    ? async (url: string, init: RequestInit) => {
        const response = await apiFetch(url, init)
        const set = response.headers.getSetCookie()
        client.responseCookies?.push(...set)
        // Later calls of this request must see them, e.g. the cart an upload just created.
        client.cookie = withSetCookies(client.cookie, set)
        return response
      }
    : (url: string, init: RequestInit) => apiFetch(url, init)
  // Catalog reads are `GET /api/catalog/...`; every other Shop area is a plain JSON `/rpc/shop` route.
  return createShopClient({ origin, headers, fetch: collect })
}

// The channel does not depend on the visitor's language; cache it briefly per visitor host.
// Only successful lookups are stored, so unknown hosts cannot grow the map.
const CHANNEL_INFO_TTL_MS = 10_000
const channelInfoCache = new Map<string, { at: number; info: ChannelInfo }>()

/** Resolve the channel once per request (short in-memory TTL; no per-request round trip on a hit). */
export async function getChannelInfo(api: ShopClient = createShopApi()): Promise<ChannelInfo> {
  const now = Date.now()
  const key = requestHost.getStore() ?? ""
  const cached = channelInfoCache.get(key)
  if (cached && now - cached.at < CHANNEL_INFO_TTL_MS) return cached.info
  const info = await api.catalog.channelInfo()
  channelInfoCache.set(key, { at: now, info })
  return info
}
