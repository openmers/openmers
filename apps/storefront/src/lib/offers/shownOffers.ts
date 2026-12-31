import type { OfferPage } from "@openmers/contract/offers"
import type { ShopEvent } from "../shopEvents"
import type { ShopOffer } from "./loadOffers"

export type OfferPlace = {
  page: OfferPage
  /** As the visitor's address bar shows it. */
  path: string
  lang: string
  /** `null` when the server cannot tell. */
  country: string | null
  now: number
}

/** `/sale` is that page alone, `/products/*` everything below it. */
function matches(pattern: string, path: string): boolean {
  const clean = (text: string) => (text.length > 1 ? text.replace(/\/+$/, "") : text)
  return pattern.endsWith("*")
    ? path.startsWith(pattern.slice(0, -1))
    : clean(pattern) === clean(path)
}

/** What kind of page it is, by what it tells the shop's pixels, else by its address. */
export function offerPage(event: ShopEvent | null, home: boolean): OfferPage {
  if (event?.name === "product_viewed") return "product"
  if (event?.name === "collection_viewed") return "collection"
  if (event?.name === "cart_viewed") return "cart"
  return home ? "home" : "other"
}

/** The part of the audience the server can tell; device and first visits are up to the browser. */
export function isShown({ audience, startsAt, endsAt }: ShopOffer, place: OfferPlace): boolean {
  if (startsAt !== null && startsAt > place.now) return false
  if (endsAt !== null && endsAt <= place.now) return false
  const { pages, paths, hiddenPaths, countries, langs } = audience
  if (hiddenPaths.some((pattern) => matches(pattern, place.path))) return false
  if (langs.length > 0 && !langs.includes(place.lang)) return false
  if (countries.length > 0 && !(place.country && countries.includes(place.country))) return false
  if (pages.length === 0 && paths.length === 0) return true
  return pages.includes(place.page) || paths.some((pattern) => matches(pattern, place.path))
}

/** Country of the visitor where a proxy tells it; Cloudflare says XX when it does not know. */
export function visitorCountry(headers: Headers): string | null {
  const country = headers.get("cf-ipcountry") ?? ""
  return /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null
}
