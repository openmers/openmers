import type { EventItem, ShopEvent } from "./shopEvents"

// How each service calls the shop's events; pure, so it is tested without a browser.

export type BrowserEvent = ShopEvent | { name: "page_viewed"; data: Record<string, never> }

/** Query names that mean something to a pixel; anything else may be a secret (an order's token). */
const SHARED_QUERY = /^(utm_\w+|gclid|wbraid|gbraid|fbclid|q|page|variant)$/

/** The page address without what only the shop and this visitor should know. */
export function sharedUrl(href: string): { url: string; hidden: boolean } {
  const url = new URL(href)
  const names = [...url.searchParams.keys()]
  for (const name of names) if (!SHARED_QUERY.test(name)) url.searchParams.delete(name)
  url.hash = ""
  return { url: url.toString(), hidden: names.some((name) => /token|reservation/.test(name)) }
}

const itemsOf = ({ data }: BrowserEvent): EventItem[] =>
  "items" in data ? data.items : "item" in data ? [data.item] : []

const GOOGLE: Partial<Record<BrowserEvent["name"], string>> = {
  product_viewed: "view_item",
  collection_viewed: "view_item_list",
  search_submitted: "search",
  product_added_to_cart: "add_to_cart",
  cart_viewed: "view_cart",
  checkout_started: "begin_checkout",
  checkout_completed: "purchase",
}

/** `gtag("event", name, params)`; `null` where the tag already counts it (page views). */
export function googleEvent(event: BrowserEvent): [string, Record<string, unknown>] | null {
  const name = GOOGLE[event.name]
  if (!name) return null
  if (event.name === "search_submitted") return [name, { search_term: event.data.query }]
  if (event.name === "collection_viewed") return [name, { item_list_name: event.data.title }]
  const items = itemsOf(event).map((item) => ({
    item_id: item.id,
    item_name: item.name,
    item_variant: item.variant,
    price: item.price ?? undefined,
    quantity: item.quantity,
  }))
  return [name, { ...moneyOf(event), items, ...orderOf(event, "transaction_id") }]
}

const META: Partial<Record<BrowserEvent["name"], string>> = {
  page_viewed: "PageView",
  product_viewed: "ViewContent",
  search_submitted: "Search",
  product_added_to_cart: "AddToCart",
  checkout_started: "InitiateCheckout",
  checkout_completed: "Purchase",
}

/** `fbq("track", name, params)`. */
export function metaEvent(event: BrowserEvent): [string, Record<string, unknown>] | null {
  const name = META[event.name]
  if (!name) return null
  if (event.name === "page_viewed") return [name, {}]
  if (event.name === "search_submitted") return [name, { search_string: event.data.query }]
  const items = itemsOf(event)
  return [
    name,
    {
      ...moneyOf(event),
      content_type: "product",
      content_ids: items.map((item) => item.id),
      ...orderOf(event, "order_id"),
    },
  ]
}

function moneyOf({ data }: BrowserEvent): { value?: number; currency?: string } {
  if (!("currency" in data)) return {}
  const value = "total" in data ? data.total : (data.item.price ?? undefined)
  return value === undefined ? { currency: data.currency } : { value, currency: data.currency }
}

const orderOf = ({ data }: BrowserEvent, key: string) =>
  "order" in data ? { [key]: data.order } : {}
