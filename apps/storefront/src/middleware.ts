import { defineMiddleware } from "astro:middleware"
import { RpcError } from "@openmers/contract/client"
import { needsNoStore } from "./lib/cacheHeader"
import { isCrossSiteRequest } from "./lib/csrfGuard"
import { primaryLocation } from "./lib/domainRedirect"
import { requestClient, requestHost } from "./lib/requestHost"
import { applyBaseSecurityHeaders } from "./lib/securityHeader"
import { visitorFrom } from "./lib/visitor"

// The admin Store tab embeds the storefront in an iframe; only the admin origin may frame it.
const adminOrigin = process.env.OPENMERS_ADMIN_ORIGIN ?? "http://localhost:5173"

// Without this a rate limited render surfaces as "page not found".
function tooManyRequests(error: unknown): Response {
  if (!(error instanceof RpcError) || error.code !== "RATE_LIMITED") throw error
  return new Response("Too many requests, please try again in a minute.", {
    status: 429,
    headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" },
  })
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { request } = context
  if (isCrossSiteRequest(request)) {
    return new Response("Forbidden", {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  }
  // A secondary domain the channel configured as "redirect" is canonicalised before rendering, so
  // the SSR API client never receives the API's 301 and cannot follow it in a loop.
  const canonical = await primaryLocation(request)
  if (canonical) {
    return new Response(null, {
      status: 301,
      headers: { location: canonical, "cache-control": "public, max-age=3600" },
    })
  }
  // Forward the visitor (cookie included) so personalized catalog reads see the session; an
  // anonymous request still has no cookie and stays cacheable.
  const client = visitorFrom(context)
  const response = await requestClient
    .run(client, () => requestHost.run(request.headers.get("host") ?? "", () => next()))
    .catch(tooManyRequests)
  for (const cookie of client.responseCookies ?? []) response.headers.append("set-cookie", cookie)
  if (needsNoStore(request, response)) response.headers.set("cache-control", "private, no-store")
  applyBaseSecurityHeaders(request, response)
  response.headers.set("Content-Security-Policy", `frame-ancestors 'self' ${adminOrigin}`)
  return response
})
