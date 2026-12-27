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
  return redirectWithCookies(
    visitor,
    safeNextPath(context.url.searchParams.get("redirect")) ?? "/",
    302,
  )
}
