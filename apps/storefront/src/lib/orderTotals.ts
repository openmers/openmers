/** `subtotal + shipping + payment fee + tip = total`; discount and tax are already inside those amounts. */
export type OrderTotalsModel = {
  subtotalText: string
  /** `null` when the order has no discount. */
  discountText: string | null
  shippingText: string
  /** `null` when paying this way cost nothing extra. */
  paymentFeeText: string | null
  /** `null` without one. */
  tipText: string | null
  taxText: string
  totalText: string
}

type Amounts = Record<
  "totalGross" | "shippingTotal" | "paymentFee" | "tip" | "discountTotal" | "taxTotal",
  number
>

export function orderTotals(order: Amounts, money: (minor: number) => string): OrderTotalsModel {
  return {
    subtotalText: money(order.totalGross - order.shippingTotal - order.tip),
    discountText: order.discountTotal > 0 ? money(order.discountTotal) : null,
    shippingText: money(order.shippingTotal - order.paymentFee),
    paymentFeeText: order.paymentFee > 0 ? money(order.paymentFee) : null,
    tipText: order.tip > 0 ? money(order.tip) : null,
    taxText: money(order.taxTotal),
    totalText: money(order.totalGross),
  }
}
