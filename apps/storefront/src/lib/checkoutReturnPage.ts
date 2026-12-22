import { RpcError } from "@openmers/contract/client"
import { type ChannelInfo, createShopApi } from "./api"
import { type CheckoutPageContext, type CheckoutPageResult, MISSING_STATUS } from "./checkoutPage"
import { type CheckoutRoute, returnLocation } from "./checkoutRoutes"
import { copyResponseCookies, redirectWithCookies, visitorFrom } from "./visitor"

/** Same cap as `shop.checkout.return` input `reservation`. */
const RESERVATION_MAX_LENGTH = 64

/** The page a payment provider sends the buyer back to. */
export async function handleReturn(
  Astro: CheckoutPageContext,
  route: CheckoutRoute,
  info: ChannelInfo,
): Promise<CheckoutPageResult> {
  const reservation = Astro.url.searchParams.get("reservation")?.trim() ?? ""
  const base = {
    lang: route.lang,
    defaultLang: info.defaultLang,
    canonicalPath: route.returnPath,
    title: "Payment return",
    description: "Payment return",
    reservation,
    returnPath: route.returnPath,
    checkoutPath: route.checkoutPath,
    cartPath: route.cartPath,
  }
  // The contract rejects empty and overlong ids; no such reservation can exist, so answer 404 here.
  if (!reservation || reservation.length > RESERVATION_MAX_LENGTH) {
    Astro.response.status = MISSING_STATUS
    return {
      view: "return",
      props: { ...base, reservation: "", status: "not_found" },
    }
  }

  const visitor = visitorFrom(Astro)
  const api = createShopApi(route.lang, visitor)
  try {
    const back = await api.checkout.return({ reservation })
    const location = returnLocation(route, info, reservation, back)
    if (location) return { response: redirectWithCookies(visitor, location, 303) }
    copyResponseCookies(visitor, Astro.response.headers)
    return {
      view: "return",
      props: { ...base, status: back.status as Exclude<typeof back.status, "placed"> },
    }
  } catch (error) {
    if (error instanceof RpcError && error.code === "NOT_FOUND") {
      Astro.response.status = MISSING_STATUS
      return { view: "return", props: { ...base, status: "not_found" } }
    }
    throw error
  }
}
