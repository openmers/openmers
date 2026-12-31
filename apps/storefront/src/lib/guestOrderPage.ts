import { RpcError } from "@openmers/contract/client"
import { m } from "../paraglide/messages.js"
import {
  type OrderDetailModel,
  type ReturnSummaryModel,
  toOrderDetailModel,
  toReturnListModel,
} from "./accountOrders"
import { createShopApi, getChannelInfo, type ShopClient, type ShopVisitor } from "./api"
import { type FindOrderProps, submitFindOrder } from "./findOrder"
import { pageLang } from "./i18n"
import { type AfterProps, afterOrder } from "./offers/afterOrder"
import {
  claimDownload,
  type DownloadModel,
  downloadErrorMessage,
  downloadRedirect,
  postedDownloadId,
  toDownloadModels,
} from "./orderDownloads"
import { type GiftCardModel, toGiftCardModels } from "./orderGiftCards"
import { langInPath } from "./pageAddress"
import {
  parseReturnForm,
  returnableFormLines,
  returnErrorCode,
  returnErrorMessage,
  returnStatusMessage,
} from "./returnForm"
import { type ReturnSettingsModel, toReturnSettingsModel } from "./returnSettings"
import { buildPath } from "./routes"
import { copyResponseCookies, type VisitorContext, visitorFrom } from "./visitor"

// Guest order page (`/order?token=otk_…`), linked from the order mail. The token is a bearer
// secret: the page is never cached or indexed, its referrer never carries the query, and every bad
// token ends on the same plain not-found page that says nothing about why.

/** Public path; the order mail builds the same path on the channel's primary domain. */
export const GUEST_ORDER_PATH = "/order"

export const guestOrderPath = (lang: string, defaultLang: string) =>
  `${lang === defaultLang ? "" : `/${lang}`}${GUEST_ORDER_PATH}`

export const GUEST_ORDER_HEADERS = {
  "cache-control": "no-store",
  // Not `no-referrer`: browsers then send `Origin: null` on the return form POST and the CSRF
  // check refuses it. `strict-origin` keeps the Origin and sends only the origin as referrer.
  "referrer-policy": "strict-origin",
  "x-robots-tag": "noindex",
} as const

const PREFIX = "otk_"
// Same bounds as the `shop.orders.guest` input; anything outside them can never match.
const MIN_LENGTH = 5
const MAX_LENGTH = 200

/** The guest token from the query string, or `null` when it cannot be one. */
export function guestOrderToken(url: URL): string | null {
  const token = (url.searchParams.get("token") ?? "").trim()
  if (!token.startsWith(PREFIX) || token.length < MIN_LENGTH || token.length > MAX_LENGTH) {
    return null
  }
  return token
}

type GuestOrder = Awaited<ReturnType<ShopClient["orders"]["guest"]>>["order"]

/** The order the token opens; unknown, revoked or other-channel tokens are `null`. */
export async function loadGuestOrder(
  api: ShopClient,
  token: string | null,
): Promise<GuestOrder | null> {
  if (token === null) return null
  try {
    return (await api.orders.guest({ token })).order
  } catch (error) {
    if (error instanceof RpcError && error.code === "NOT_FOUND") return null
    throw error
  }
}

export type GuestOrderContext = VisitorContext & {
  url: URL
  params: Record<string, string | undefined>
  request: { method: string; formData: () => Promise<FormData> }
  response: { status: number; headers: Headers }
}

export type GuestOrderProps = OrderDetailModel &
  AfterProps & {
    lang: string
    defaultLang: string
    title: string
    canonicalPath: string
    returnSettings: ReturnSettingsModel
    returns: ReturnSummaryModel[]
    downloads: DownloadModel[]
    giftCards: GiftCardModel[]
    idempotencyKey: string
    statusMessage: string | null
    errorMessage: string | null
  }

export type GuestOrderResult =
  | { view: "missing" }
  | { view: "find"; props: FindOrderProps }
  | { view: "order"; props: GuestOrderProps }
  | { response: Response }

type Outcome = { status: string | null; error: string | null }

/**
 * Return form POST, answered on the same page instead of a redirect so the token never lands in a
 * `Location` header. A browser resubmit sends the same idempotency key and replays the first answer.
 */
export async function submitGuestReturn(
  api: ShopClient,
  headers: Record<string, string>,
  token: string,
  order: GuestOrder,
  formData: FormData,
): Promise<Outcome> {
  // Earlier non-rejected returns shrink the maximum; a line with nothing left is not offered.
  const lines = returnableFormLines(order.lines)
  const parsed = parseReturnForm(formData, lines)
  if (!parsed.ok) return { status: null, error: parsed.error }
  const key = formData.get("idempotencyKey")
  headers["Idempotency-Key"] = (typeof key === "string" && key.trim()) || crypto.randomUUID()
  try {
    await api.returns.request({
      token,
      lines: parsed.lines,
      kind: parsed.kind,
      ...(parsed.reason ? { reason: parsed.reason } : {}),
      ...(parsed.wantsInstead ? { wantsInstead: parsed.wantsInstead } : {}),
    })
    return { status: "return_requested", error: null }
  } catch (error) {
    const code = error instanceof RpcError ? returnErrorCode(error.code) : "request_failed"
    return { status: null, error: code }
  }
}

/**
 * "Buy again" for the guest page: re-adds the token's order from the cart rules and redirects to
 * the cart. Only the skipped count travels in the URL, never the token, line names or order data.
 */
export async function submitGuestReorder(
  api: ShopClient,
  visitor: ShopVisitor,
  token: string,
  cartPath: string,
): Promise<{ response: Response } | { error: string }> {
  try {
    const result = await api.reorder.apply({ token })
    const query = new URLSearchParams({ reordered: "1" })
    if (result.skipped.length > 0) query.set("skipped", String(result.skipped.length))
    const headers = new Headers({ location: `${cartPath}?${query}`, "cache-control": "no-store" })
    copyResponseCookies(visitor, headers)
    return { response: new Response(null, { status: 303, headers }) }
  } catch {
    // Answer on the same page instead of redirecting, so the token never lands in `Location`.
    return { error: "reorder_failed" }
  }
}

export async function handleGuestOrderPage(Astro: GuestOrderContext): Promise<GuestOrderResult> {
  for (const [name, value] of Object.entries(GUEST_ORDER_HEADERS)) {
    Astro.response.headers.set(name, value)
  }
  const info = await getChannelInfo()
  const { defaultLang } = info
  // A language the shop dropped still opens the order: the link in an old mail must keep working.
  const lang = pageLang(`/${langInPath(Astro) ?? ""}`, info)
  // Visitor headers keep the API's per-visitor rate limit on token guesses.
  const extraHeaders: Record<string, string> = {}
  const visitor = visitorFrom(Astro)
  const api = createShopApi(lang, visitor, extraHeaders)
  const canonicalPath = guestOrderPath(lang, defaultLang)
  // without a link the buyer asks for a new one
  if (!Astro.url.searchParams.has("token")) {
    const found =
      Astro.request.method === "POST"
        ? await submitFindOrder(api, await Astro.request.formData())
        : { number: "", email: "", statusMessage: null, errorMessage: null }
    const needsEmail = info.sendsEmail === false
    return { view: "find", props: { ...found, lang, defaultLang, canonicalPath, needsEmail } }
  }
  const token = guestOrderToken(Astro.url)
  const order = await loadGuestOrder(api, token)
  if (!order || token === null) {
    Astro.response.status = 404
    return { view: "missing" }
  }
  // checkout sends a guest here once the order is placed
  const placed = Astro.url.searchParams.get("status") === "order_placed"
  let outcome: Outcome = { status: placed ? "order_placed" : null, error: null }
  const formData = Astro.request.method === "POST" ? await Astro.request.formData() : null
  const answer = formData?.get("action") === "after" ? formData : null
  if (formData && !answer) {
    if (formData.get("action") === "reorder") {
      const cartPath = buildPath({ lang, section: "cart" }, defaultLang)
      const result = await submitGuestReorder(api, visitor, token, cartPath)
      if ("response" in result) return result
      outcome = { status: null, error: result.error }
    } else {
      const downloadId = postedDownloadId(formData)
      if (downloadId !== null) {
        // The token goes to the API, never into the redirect; the API checks it owns the entitlement.
        const claimed = await claimDownload(api, downloadId, token)
        if ("url" in claimed) return { response: downloadRedirect(claimed.url) }
        outcome = { status: null, error: claimed.error }
      } else {
        outcome = await submitGuestReturn(api, extraHeaders, token, order, formData)
      }
    }
  }
  const offered = await afterOrder(api, visitor, { token }, answer, { lang, defaultLang })
  if ("response" in offered) return offered
  copyResponseCookies(visitor, Astro.response.headers)
  delete extraHeaders["Idempotency-Key"]
  // A new return changes what is still returnable; the order read before the submit is stale.
  const fresh = outcome.status ? ((await loadGuestOrder(api, token)) ?? order) : order
  const [settings, list, downloads] = await Promise.all([
    api.returns.settings(),
    api.returns.list({ token }),
    api.downloads.list({ token }),
  ])
  return {
    view: "order",
    props: {
      ...toOrderDetailModel(fresh, lang, defaultLang),
      ...offered,
      lang,
      defaultLang,
      title: m.order({ number: order.number }),
      canonicalPath,
      returnSettings: toReturnSettingsModel(settings, lang),
      returns: toReturnListModel(list.items, lang),
      downloads: toDownloadModels(downloads.items, lang, Date.now()),
      giftCards: toGiftCardModels(downloads.giftCards, lang),
      idempotencyKey: crypto.randomUUID(),
      statusMessage: returnStatusMessage(outcome.status),
      errorMessage: downloadErrorMessage(outcome.error) ?? returnErrorMessage(outcome.error),
    },
  }
}
