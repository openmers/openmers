import { m } from "../paraglide/messages.js"
import type { CartData } from "./cartView"
import { formatPrice } from "./present"

export type CheckoutShippingModel = {
  id: string
  name: string
  description: string | null
  amountText: string
  /** When it should arrive; empty without an estimate. */
  arrivesText: string
  selected: boolean
}

/** "Arrives Dec 28 – 30" for calendar dates (YYYY-MM-DD) of the shop; empty without an estimate. */
export function arrivesText(
  delivery: { from: string; to: string } | null | undefined,
  lang: string,
): string {
  if (!delivery) return ""
  const format = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", timeZone: "UTC" })
  return m.arrives({ date: format.formatRange(Date.parse(delivery.from), Date.parse(delivery.to)) })
}

/** One offered method, ready to show. */
export function shippingView(
  option: CartData["shippingOptions"][number],
  cart: Pick<CartData, "currency" | "shippingMethod">,
  lang: string,
): CheckoutShippingModel {
  return {
    id: option.id,
    name: option.name,
    description: option.description,
    amountText: formatPrice(option.amount, cart.currency, lang),
    arrivesText: arrivesText(option.delivery, lang),
    selected: option.id === cart.shippingMethod,
  }
}
