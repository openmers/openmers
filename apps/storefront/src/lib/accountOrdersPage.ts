import { RpcError } from "@openmers/contract/client"
import { m } from "../paraglide/messages.js"
import { submitCancel, submitReorder, submitReturn } from "./accountOrderActions"
import {
  toOrderDetailModel,
  toOrderListModel,
  toReturnListModel,
  validCursor,
} from "./accountOrders"
import type { AccountOrderDetailProps, AccountOrdersResult } from "./accountOrdersView"
import {
  accountOrderPath,
  accountOrdersPath,
  accountPath,
  resolveAccountRoute,
} from "./accountRoutes"
import { createShopApi, getChannelInfo } from "./api"
import { signInTo } from "./nextPath"
import { afterOrder } from "./offers/afterOrder"
import * as downloads from "./orderDownloads"
import { toGiftCardModels } from "./orderGiftCards"
import { langInPath, visiblePath } from "./pageAddress"
import { returnErrorMessage, returnStatusMessage } from "./returnForm"
import { toReturnSettingsModel } from "./returnSettings"
import { buildPath } from "./routes"
import {
  copyResponseCookies,
  redirectWithCookies,
  type VisitorContext,
  visitorFrom,
} from "./visitor"

// Request handling for the list/detail/document order pages (root + language-prefixed). Templates
// only print a prebuilt model; every money and date string is resolved here.

export type AccountOrdersContext = VisitorContext & {
  request: { method: string; headers: Headers; formData: () => Promise<FormData> }
  url: URL
  params: Record<string, string | undefined>
  response: { status: number; headers: Headers }
}

const MISSING_STATUS = 404
const NOT_FOUND = "NOT_FOUND"
const UNAUTHENTICATED = "UNAUTHENTICATED"

function isCode(error: unknown, code: string): boolean {
  return error instanceof RpcError && error.code === code
}

function missing(
  Astro: AccountOrdersContext,
  lang: string,
  defaultLang: string,
): AccountOrdersResult {
  Astro.response.status = MISSING_STATUS
  return { view: "missing", lang, defaultLang }
}

type Resolved =
  | { info: Awaited<ReturnType<typeof getChannelInfo>>; lang: string; defaultLang: string }
  | { response: Response }
  | AccountOrdersResult

/** Language guard shared by the three pages; a default-language prefix redirects, unknown 404s. */
async function resolve(
  Astro: AccountOrdersContext,
  target: (defaultLang: string) => string,
): Promise<Resolved> {
  const info = await getChannelInfo()
  Astro.response.headers.set("cache-control", "no-store")
  Astro.response.headers.set("x-robots-tag", "noindex")
  const route = resolveAccountRoute(langInPath(Astro), info)
  if (route === null) {
    Astro.response.status = MISSING_STATUS
    return { view: "missing", lang: info.defaultLang, defaultLang: info.defaultLang }
  }
  if ("redirect" in route) {
    const status = Astro.request.method === "GET" ? 301 : 308
    const location = `${target(info.defaultLang)}${Astro.url.search}`
    return {
      response: new Response(null, { status, headers: { location, "cache-control": "no-store" } }),
    }
  }
  return { info, lang: route.lang, defaultLang: info.defaultLang }
}

function signInFor(lang: string, defaultLang: string): string {
  return accountPath(lang, defaultLang, "signIn")
}

/** `/account/orders` list with a validated cursor. */
export async function handleAccountOrders(
  Astro: AccountOrdersContext,
): Promise<AccountOrdersResult> {
  const resolved = await resolve(Astro, (defaultLang) =>
    accountOrdersPath(defaultLang, defaultLang),
  )
  if ("response" in resolved) return resolved
  if ("view" in resolved) return resolved

  const { lang, defaultLang } = resolved
  const visitor = visitorFrom(Astro)
  const api = createShopApi(lang, visitor)
  const cursor = validCursor(Astro.url.searchParams.get("cursor"))
  try {
    const page = await api.orders.list(cursor ? { cursor } : {})
    copyResponseCookies(visitor, Astro.response.headers)
    return {
      view: "orders",
      props: {
        lang,
        defaultLang,
        canonicalPath: accountOrdersPath(lang, defaultLang),
        title: "Your orders",
        description: "Your orders",
        ordersPath: accountOrdersPath(lang, defaultLang),
        accountPath: accountPath(lang, defaultLang),
        signInPath: signInFor(lang, defaultLang),
        orders: toOrderListModel(page, lang, defaultLang),
      },
    }
  } catch (error) {
    if (isCode(error, UNAUTHENTICATED)) {
      return {
        response: redirectWithCookies(
          visitor,
          signInTo(signInFor(lang, defaultLang), visiblePath(Astro)),
          302,
        ),
      }
    }
    throw error
  }
}

/** Order detail; POST opens a return on the same page. */
export async function handleAccountOrder(
  Astro: AccountOrdersContext,
): Promise<AccountOrdersResult> {
  const id = Astro.params.id ?? ""
  const resolved = await resolve(Astro, (defaultLang) =>
    accountOrderPath(defaultLang, defaultLang, id),
  )
  if ("response" in resolved) return resolved
  if ("view" in resolved) return resolved

  const { lang, defaultLang } = resolved
  const visitor = visitorFrom(Astro)
  const extraHeaders: Record<string, string> = {}
  const api = createShopApi(lang, visitor, extraHeaders)
  const actionPath = accountOrderPath(lang, defaultLang, id)
  try {
    const { order } = await api.orders.get({ id })
    const lines = order.lines.map((line) => ({ id: line.id, quantity: line.quantity }))
    const formData = Astro.request.method === "POST" ? await Astro.request.formData() : null
    const answer = formData?.get("action") === "after" ? formData : null
    if (formData && !answer) {
      if (formData.get("action") === "reorder") {
        const cartPath = buildPath({ lang, section: "cart" }, defaultLang)
        return {
          response: await submitReorder(
            api,
            visitor,
            id,
            cartPath,
            actionPath,
            signInTo(signInFor(lang, defaultLang), actionPath),
          ),
        }
      }
      if (formData.get("action") === "cancel") {
        const signIn = signInTo(signInFor(lang, defaultLang), actionPath)
        return { response: await submitCancel(api, visitor, id, actionPath, signIn) }
      }
      const downloadId = downloads.postedDownloadId(formData)
      if (downloadId !== null) {
        // The API claims only the signed-in customer's own entitlements; others are refused.
        const claimed = await downloads.claimDownload(api, downloadId)
        if ("error" in claimed) {
          const location = `${actionPath}?error=${claimed.error}`
          return { response: redirectWithCookies(visitor, location, 303) }
        }
        const response = downloads.downloadRedirect(claimed.url)
        copyResponseCookies(visitor, response.headers)
        return { response }
      }
      return {
        response: await submitReturn(
          api,
          extraHeaders,
          visitor,
          id,
          actionPath,
          signInTo(signInFor(lang, defaultLang), actionPath),
          lines,
          formData,
        ),
      }
    }
    const [settings, list, owned] = await Promise.all([
      api.returns.settings(),
      api.returns.list({ orderId: id }),
      api.downloads.list({ orderId: id }),
    ])
    const offered = await afterOrder(api, visitor, { orderId: id }, answer, { lang, defaultLang })
    if ("response" in offered) return offered
    copyResponseCookies(visitor, Astro.response.headers)
    const props: AccountOrderDetailProps = {
      ...toOrderDetailModel(order, lang, defaultLang),
      ...offered,
      lang,
      defaultLang,
      canonicalPath: actionPath,
      title: m.order({ number: order.number }),
      description: m.order({ number: order.number }),
      ordersPath: accountOrdersPath(lang, defaultLang),
      accountPath: accountPath(lang, defaultLang),
      signInPath: signInFor(lang, defaultLang),
      returnSettings: toReturnSettingsModel(settings, lang),
      returns: toReturnListModel(list.items, lang),
      returnActionPath: actionPath,
      downloads: downloads.toDownloadModels(owned.items, lang, Date.now()),
      giftCards: toGiftCardModels(owned.giftCards, lang),
      idempotencyKey: crypto.randomUUID(),
      statusMessage: returnStatusMessage(Astro.url.searchParams.get("status")),
      errorMessage:
        downloads.downloadErrorMessage(Astro.url.searchParams.get("error")) ??
        returnErrorMessage(Astro.url.searchParams.get("error")),
    }
    return { view: "order", props }
  } catch (error) {
    if (isCode(error, UNAUTHENTICATED)) {
      return {
        response: redirectWithCookies(
          visitor,
          signInTo(signInFor(lang, defaultLang), visiblePath(Astro)),
          302,
        ),
      }
    }
    if (isCode(error, NOT_FOUND)) return missing(Astro, lang, defaultLang)
    throw error
  }
}
