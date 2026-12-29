import type { APIRoute } from "astro"
import { createShopApi } from "../../lib/api"
import { safeNextPath } from "../../lib/nextPath"
import { redirectWithCookies, visitorFrom } from "../../lib/visitor"

/**
 * `/discount/<code>?redirect=/path`: puts the code in the visitor's cart, a new one if need be, and leads
 * them on. A code that is over still brings its visitor in.
 */
export const GET: APIRoute = async (context) => {
  const visitor = visitorFrom(context)
  const code = (context.params.code ?? "").trim()
  if (code && code.length <= 64) {
    await createShopApi(undefined, visitor)
      .cart.applyCoupon({ code, create: true })
      .catch(() => undefined)
  }
  const target = new URL(
    safeNextPath(context.url.searchParams.get("redirect")) ?? "/",
    context.url.origin,
  )
  // The message or advertisement that led here is counted on the page that opens.
  for (const [name, value] of context.url.searchParams)
    if (name.startsWith("utm_")) target.searchParams.set(name, value)
  return redirectWithCookies(visitor, target.pathname + target.search + target.hash, 302)
}
