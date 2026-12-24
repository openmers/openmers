import { addressTextLines } from "../../../lib/address"
import type { OrderView } from "../../orders"
import { longDay } from "../../pages/legal/variables/fill"
import type { OrderValues } from "../../pages/legal/variables/names"
import { documentLang } from "../labels"
import { money } from "../render/helpers"

type Address = Record<string, unknown> | null

/** What the variables of a sales text stand for in this order. */
export function orderValues(
  order: OrderView,
  buyer: { email: string; billingAddress: Address },
  timezone: string,
): OrderValues {
  const lang = documentLang(order.lang)
  const price = money(lang, order.currency)
  const billing = buyer.billingAddress ?? order.shippingAddress
  const field = (name: string) => {
    const value = billing?.[name] || order.shippingAddress?.[name]
    return typeof value === "string" ? value.trim() : ""
  }
  const lines = (address: Address) => addressTextLines(address, lang).join("\n")
  return {
    order_number: order.number,
    order_date: longDay(order.placedAt, timezone, lang),
    order_items: order.lines
      .map((l) => `${l.quantity} × ${l.name}: ${price(l.unitPriceGross * l.quantity)}`)
      .join("\n"),
    order_total: price(order.totalGross),
    shipping_fee: price(order.shippingTotal - order.paymentFee),
    payment_method: order.paymentMethod ?? null,
    buyer_name: [field("firstName"), field("lastName")].filter(Boolean).join(" "),
    buyer_email: buyer.email,
    buyer_phone: field("phone"),
    buyer_tax_id: field("taxId"),
    billing_address: lines(billing),
    shipping_address: lines(order.shippingAddress) || (order.pickup ?? null),
  }
}
