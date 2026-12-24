import { createShopApi, getChannelInfo, type ShopClient } from "./api"
import { langInPath } from "./pageAddress"
import { buildPath } from "./routes"
import { resolveSearchLang } from "./searchPage"
import { copyResponseCookies, type VisitorContext, visitorFrom } from "./visitor"

// Quick order (`/quick-order`): a JS-free form of `sku,quantity` lines. The POST adds them through
// the shop cart route and renders one result per line on the same page, then links to the cart.

/** Same cap as the contract; a longer paste is cut so it is answered per line instead of 400. */
const MAX_CSV = 100_000
/** Form bodies above this are refused before reading (the textarea plus encoding overhead). */
const MAX_BODY = 400_000

export type QuickOrderResult = { sku: string; quantity: number; status: string; message: string }
export type QuickOrderOutcome = {
  results: QuickOrderResult[]
  errors: { line: number; message: string }[]
  failed: boolean
}

/** Shopper wording per API status; a refused row says why when the code is known. */
export function resultMessage(status: string, code?: string): string {
  if (status === "added") return "Added to cart"
  if (status === "not_found") return "SKU not found"
  if (status === "multiple_error") return "SKU matches more than one product"
  if (code === "INVALID_INPUT") return "Quantity must be between 1 and 9999"
  if (code?.startsWith("PERSONALIZATION"))
    return "Needs personalization; add it from the product page"
  return "Could not be added"
}

/** `/quick-order` for the default language, `/{lang}/quick-order` otherwise (never localized). */
export function quickOrderPath(lang: string, defaultLang: string): string {
  const prefix = lang.toLowerCase() === defaultLang.toLowerCase() ? "" : `/${lang}`
  return `${prefix}/quick-order`
}

/** Sends the pasted lines; any API failure becomes one generic notice so the paste is kept. */
export async function runQuickOrder(api: ShopClient, csv: string): Promise<QuickOrderOutcome> {
  try {
    const out = await api.cart.addMany({ csv: csv.slice(0, MAX_CSV) })
    return {
      results: out.results.map((r) => ({ ...r, message: resultMessage(r.status, r.code) })),
      errors: out.errors,
      failed: false,
    }
  } catch {
    return { results: [], errors: [], failed: true }
  }
}

export type QuickOrderPageContext = VisitorContext & {
  request: Request
  url: URL
  params: Record<string, string | undefined>
  response: { status: number; headers: Headers }
}

export type QuickOrderProps = {
  lang: string
  defaultLang: string
  canonicalPath: string
  title: string
  description: string
  cartPath: string
  csv: string
  outcome: QuickOrderOutcome | null
}

export type QuickOrderPageResult =
  | { response: Response }
  | { view: "missing"; lang: string; defaultLang: string }
  | { view: "quickOrder"; props: QuickOrderProps }

/** Language guard, then the form (GET) or the per-line results of the submitted lines (POST). */
export async function handleQuickOrderPage(
  Astro: QuickOrderPageContext,
): Promise<QuickOrderPageResult> {
  const info = await getChannelInfo()
  Astro.response.headers.set("cache-control", "no-store")
  if (info.type !== "b2b" && info.type !== "hybrid") {
    Astro.response.status = 404
    return { view: "missing", lang: info.defaultLang, defaultLang: info.defaultLang }
  }
  const resolved = resolveSearchLang(langInPath(Astro), info)
  if (resolved === null) {
    Astro.response.status = 404
    return { view: "missing", lang: info.defaultLang, defaultLang: info.defaultLang }
  }
  if ("redirect" in resolved) {
    const location = quickOrderPath(info.defaultLang, info.defaultLang)
    return { response: new Response(null, { status: 301, headers: { location } }) }
  }
  const lang = resolved.lang
  const defaultLang = info.defaultLang
  let csv = ""
  let outcome: QuickOrderOutcome | null = null
  if (Astro.request.method === "POST") {
    const length = Number(Astro.request.headers.get("content-length") ?? Number.NaN)
    if (!(length <= MAX_BODY)) {
      return { response: new Response("Request too large", { status: 413 }) }
    }
    const value = (await Astro.request.formData()).get("csv")
    csv = typeof value === "string" ? value : ""
    const visitor = visitorFrom(Astro)
    outcome = await runQuickOrder(createShopApi(lang, visitor), csv)
    copyResponseCookies(visitor, Astro.response.headers)
  }
  return {
    view: "quickOrder",
    props: {
      lang,
      defaultLang,
      canonicalPath: quickOrderPath(lang, defaultLang),
      title: "Quick order",
      description: "Add many products to the cart by SKU.",
      cartPath: buildPath({ lang, section: "cart" }, defaultLang),
      csv,
      outcome,
    },
  }
}
