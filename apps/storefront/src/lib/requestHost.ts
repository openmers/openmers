import { AsyncLocalStorage } from "node:async_hooks"
import type { ShopAddresses } from "@openmers/contract/shortAddress"
import type { ShopVisitor } from "./api"

// The API call is server to server, so its Host is the API's own address; the visitor's domain
// (which selects the channel) travels in a header. Set once per request by the middleware.
export const requestHost = new AsyncLocalStorage<string>()

// The visitor's address chain, for the API's per-client rate limit: without it every cookie-less
// read counts against the storefront server's own address.
export const requestClient = new AsyncLocalStorage<ShopVisitor>()

/** Selected market of the visitor (cookie-backed): currency applied to every API call. */
export const requestMarket = new AsyncLocalStorage<{ currency: string; lang: string } | undefined>()

/** The shop's IANA time zone; every date on a page is shown in it. */
export const requestTimezone = new AsyncLocalStorage<string>()

/** Whether products and collections of the shop stand right behind its domain. */
export const requestAddresses = new AsyncLocalStorage<ShopAddresses | undefined>()
