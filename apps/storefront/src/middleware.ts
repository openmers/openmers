import { defineMiddleware } from "astro:middleware"
import { adminOrigin } from "./lib/adminOrigin"
import { forwardToApi } from "./lib/apiFetch"
import { isApiPath, withoutMissingFile } from "./lib/apiPath"
import { needsNoStore } from "./lib/cacheHeader"
import { CLOSED_PATH, closedAnswer } from "./lib/closedShop"
import { isCrossSiteRequest } from "./lib/csrfGuard"
import { primaryLocation } from "./lib/domainRedirect"
import { errorAnswer } from "./lib/errorAnswer"
import { localeOf, pageLang, requestLocale, t } from "./lib/i18n"
import { localPath, marketCookieHeader, moveCart, pathInMarket, resolveMarket } from "./lib/market"
import { inPreview } from "./lib/offers/pageOffers"
import { pageOf } from "./lib/pageAddress"
import {
  requestAddresses,
  requestClient,
  requestHost,
  requestMarket,
  requestTimezone,
} from "./lib/requestHost"
import { applyBaseSecurityHeaders } from "./lib/securityHeader"
import { visitorFrom } from "./lib/visitor"

export const onRequest = defineMiddleware(async (context, next) => {
  const { request } = context
  // Before the guard below: the API has its own, which lets payment providers post back.
  const { pathname } = new URL(request.url)
  if (forwardToApi && isApiPath(pathname)) {
    return withoutMissingFile(pathname, await forwardToApi(request))
  }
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
  const host = request.headers.get("host") ?? ""
  const response = await requestClient
    .run(client, () =>
      requestHost.run(host, async () => {
        const { info, market } = await resolveMarket(request)
        return requestAddresses.run(info?.addresses, async () => {
          const url = new URL(request.url)
          const pickedId = url.searchParams.get("om_market")
          const picked = (info?.markets ?? []).find((item) => item.id === pickedId) ?? null
          if (info && picked) {
            await requestMarket.run(picked, () => moveCart(request))
            const location = localPath(pathInMarket(url, info, picked) ?? url.pathname)
            return new Response(null, {
              status: 303,
              headers: { location, "set-cookie": marketCookieHeader(picked.id) },
            })
          }
          return requestMarket.run(
            market ? { currency: market.currency, lang: market.lang } : undefined,
            () => {
              const lang = pageLang(url.pathname, info)
              context.locals.lang = lang
              context.locals.defaultLang = info?.defaultLang ?? lang
              context.locals.t = t
              const own = info?.texts?.[lang]
              context.locals.own = (text) => own?.[text] ?? text
              return requestTimezone.run(info?.timezone ?? "UTC", () =>
                requestLocale.run(localeOf(lang), async () => {
                  const closed = await closedAnswer(context, info, () => next(CLOSED_PATH))
                  const answer =
                    closed ?? (await next(pageOf(url.pathname, info)?.concat(url.search)))
                  // whoever got in must not leave a page behind for the others
                  if (info?.closed) answer.headers.set("cache-control", "private, no-store")
                  return answer
                }),
              )
            },
          )
        })
      }),
    )
    .catch(errorAnswer)
  for (const cookie of client.responseCookies ?? []) response.headers.append("set-cookie", cookie)
  // the admin shows the same page in several small frames, and again in the editor
  if (response.ok && inPreview(context)) {
    response.headers.set("cache-control", "private, max-age=120")
  }
  if (needsNoStore(request, response)) response.headers.set("cache-control", "private, no-store")
  applyBaseSecurityHeaders(request, response)
  response.headers.set("Content-Security-Policy", `frame-ancestors 'self' ${adminOrigin}`)
  return response
})
