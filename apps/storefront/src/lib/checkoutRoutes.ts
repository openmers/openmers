import { accountOrderPath } from "./accountRoutes"
import type { ChannelInfo } from "./api"
import { buildPath } from "./routes"

// Checkout URLs. The word `checkout` is never localized: the payment provider returns to a fixed
// `/checkout/return` path, so only the language prefix moves (and the cart link follows the channel).

export type CheckoutRoute = {
  lang: string
  checkoutPath: string
  returnPath: string
  cartPath: string
}

export type CheckoutRouteResult = { route: CheckoutRoute } | { redirect: string } | null

export type CheckoutKind = "checkout" | "return"

function prefix(lang: string, defaultLang: string): string {
  return lang.toLowerCase() === defaultLang.toLowerCase() ? "" : `/${lang}`
}

/** `/checkout` for the default language, `/{lang}/checkout` otherwise. */
export function checkoutPath(lang: string, defaultLang: string): string {
  return `${prefix(lang, defaultLang)}/checkout`
}

/** The provider return URL mirrors the checkout path plus `/return`. */
export function checkoutReturnPath(lang: string, defaultLang: string): string {
  return `${checkoutPath(lang, defaultLang)}/return`
}

export type PlacedOrder = { order: { id: string } | null; guestToken: string | null }

/**
 * The buyer's page of the order just placed: their account's, or the signed one of a guest, whose
 * token this one redirect carries as the link in the order mail does.
 */
export function placedOrderPath(lang: string, defaultLang: string, placed: PlacedOrder): string {
  if (placed.guestToken)
    return `/order?token=${encodeURIComponent(placed.guestToken)}&status=order_placed`
  return placed.order
    ? `${accountOrderPath(lang, defaultLang, placed.order.id)}?status=order_placed`
    : buildPath({ lang }, defaultLang)
}

/**
 * Resolve the language for a checkout page. An unknown prefix is `null` (404); the default
 * language's prefix redirects to the prefix-less URL; otherwise the channel's own casing is used.
 */
export function resolveCheckoutRoute(
  langParam: string | undefined,
  info: ChannelInfo,
  kind: CheckoutKind,
): CheckoutRouteResult {
  const fallback = kind === "checkout" ? "/checkout" : "/checkout/return"
  let lang = info.defaultLang
  if (langParam !== undefined) {
    const wanted = langParam.toLowerCase()
    const match = info.langs.find((candidate) => candidate.toLowerCase() === wanted)
    if (!match) return null
    if (match.toLowerCase() === info.defaultLang.toLowerCase()) return { redirect: fallback }
    lang = match
  }
  return {
    route: {
      lang,
      checkoutPath: checkoutPath(lang, info.defaultLang),
      returnPath: checkoutReturnPath(lang, info.defaultLang),
      cartPath: buildPath({ lang, section: "cart" }, info.defaultLang),
    },
  }
}
