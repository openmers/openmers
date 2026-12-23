import type { CartTip } from "../../queries/cartData"
import type { ShippingTotals, TotalsLine } from "../types"

const total = (lines: readonly TotalsLine[], k: "amount" | "discount" | "net" | "tax" | "gross") =>
  lines.reduce((n, l) => n + l[k], 0)

/** The tip in minor units: a share of what the items cost after discounts, or the given amount. */
export function tipOf(
  tip: CartTip | null | undefined,
  lines: readonly TotalsLine[],
  currency: string,
): number {
  if (!tip) return 0
  if ("percent" in tip) return Math.round((total(lines, "gross") * tip.percent) / 100)
  return tip.currency === currency ? tip.amount : 0
}

/** Step 5: totals are sums of the lines (and the shipping line), never re-rounded. */
export function sumTotals(lines: readonly TotalsLine[], shipping: ShippingTotals, tip: number) {
  return {
    subtotal: total(lines, "amount"),
    discount: total(lines, "discount") + shipping.discount,
    net: total(lines, "net") + shipping.net,
    tax: total(lines, "tax") + shipping.tax,
    tip,
    gross: total(lines, "gross") + shipping.gross + tip,
  }
}
