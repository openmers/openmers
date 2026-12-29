import type { ShopEvent } from "./shopEvents"

export type VisitStep = "page" | "product" | "cart" | "checkout" | "order"

const STEPS: Partial<Record<ShopEvent["name"], VisitStep>> = {
  product_viewed: "product",
  checkout_started: "checkout",
  checkout_completed: "order",
}

/** How far the visitor got, by what the page is; an empty cart is just a page. */
export function visitStep(event: ShopEvent | null): VisitStep {
  if (event?.name === "cart_viewed") return event.data.items.length > 0 ? "cart" : "page"
  return (event && STEPS[event.name]) ?? "page"
}

const isStep = (value: unknown): value is VisitStep =>
  ["page", "product", "cart", "checkout", "order"].includes(String(value))

const label = (value: unknown) =>
  typeof value === "string" ? value.trim().slice(0, 100).toLowerCase() : ""

function searched(value: unknown) {
  const { term, found } = (value ?? {}) as Record<string, unknown>
  if (typeof term !== "string" || !term.trim()) return {}
  return { search: { term: term.trim().slice(0, 200), found: found === true } }
}

/** What the browser told, checked, with what only the server sees; `null` when it is not a visit. */
export function visitFrom(body: unknown, headers: Headers) {
  const { path, step, source, campaign, order, item, search } = (body ?? {}) as Record<
    string,
    unknown
  >
  if (typeof path !== "string" || !path.startsWith("/") || !isStep(step)) return null
  const country = headers.get("cf-ipcountry") ?? ""
  return {
    path: path.slice(0, 300),
    step,
    source: label(source),
    campaign: label(campaign),
    agent: (headers.get("user-agent") ?? "").slice(0, 500),
    // Cloudflare says XX when it does not know
    country: /^[A-Z]{2}$/.test(country) && country !== "XX" ? country : null,
    ...(step === "order" && typeof order === "string" && order
      ? { order: order.slice(0, 64) }
      : {}),
    ...(step === "product" && typeof item === "string" && item ? { item: item.slice(0, 40) } : {}),
    ...searched(search),
  }
}

/** Campaign name, else the other site's host, else empty: the visitor came by themselves. */
export function visitSource(href: string, referrer: string): string {
  const url = new URL(href)
  const campaign = url.searchParams.get("utm_source")
  if (campaign) return campaign
  if (!URL.canParse(referrer)) return ""
  const { host } = new URL(referrer)
  return host === url.host ? "" : host.replace(/^www\./, "")
}

/** Browser side: reports the opened page to the shop's own server; a failure is of no interest. */
export function sendVisit(
  step: string,
  { found, order, item }: { found?: string; order?: string; item?: string },
): void {
  // back from a payment page is not a new way in
  const paying = step === "checkout" || step === "order"
  const source = visitSource(location.href, paying ? "" : document.referrer)
  const params = new URL(location.href).searchParams
  const campaign = params.get("utm_campaign") ?? ""
  // a second page or a filter is still the same search
  const again = ["page", "facet", "sort"].some((name) => params.has(name))
  const search = found && !again ? { term: params.get("q"), found: found === "yes" } : undefined
  const body = JSON.stringify({
    path: location.pathname,
    step,
    source,
    campaign,
    order,
    item,
    search,
  })
  void fetch("/visit", { method: "POST", body, keepalive: true }).catch(() => undefined)
}
