/** `subtotal + shipping + payment fee = total`; discount and tax are already inside those amounts. */
export type OrderTotalsModel = {
  subtotalText: string
  /** `null` when the order has no discount. */
  discountText: string | null
  shippingText: string
  /** `null` when paying this way cost nothing extra. */
  paymentFeeText: string | null
  taxText: string
  totalText: string
}

type Amounts = Record<
  "totalGross" | "shippingTotal" | "paymentFee" | "discountTotal" | "taxTotal",
  number
>

export function orderTotals(order: Amounts, money: (minor: number) => string): OrderTotalsModel {
  return {
    subtotalText: money(order.totalGross - order.shippingTotal),
    discountText: order.discountTotal > 0 ? money(order.discountTotal) : null,
    shippingText: money(order.shippingTotal - order.paymentFee),
    paymentFeeText: order.paymentFee > 0 ? money(order.paymentFee) : null,
    taxText: money(order.taxTotal),
    totalText: money(order.totalGross),
  }
}
