import type { CartData } from "../queries/cartData"
import { promoteLines } from "./steps/applyPromotions"
import { applyTax } from "./steps/applyTax"
import { priceLines } from "./steps/priceLines"
import { shipCart, toAddress } from "./steps/quoteShipping"
import { sumTotals, tipOf } from "./steps/sumTotals"
import type { CalcConfig, CartTotals } from "./types"

/**
 * `calculate(cart, data) -> CartTotals` (05-sepet §2), pure: price -> promotion -> shipping ->
 * tax -> totals. Carts store no amounts; storefront, quotes and checkout call the same function.
 *
 * Shipping discounts depend on the shipping fee while free-over-amount shipping depends on the
 * discounted subtotal, so promotions run twice (both in memory): first without shipping (for the
 * discounted subtotal), then with the selected method's fee; the second pass is the result.
 * When the second pass moves the line total across the free-over threshold (a non-stackable
 * shipping promotion is ineffective at fee 0 but cuts later line promotions at the real fee),
 * no outcome satisfies both, so the first pass stands: its lines are what the threshold saw and
 * it gives no shipping discount, so the fee is charged in full.
 */
export function calculate(data: CartData, config: CalcConfig): CartTotals {
  const { lines, unavailable } = priceLines(data, config)
  const total = lines.reduce((n, l) => n + l.amount, 0)
  const discounted = (p: { lineDiscounts: Record<string, number> }) =>
    total - Object.values(p.lineDiscounts).reduce((n, d) => n + d, 0)
  const first = promoteLines(data, lines, config, 0)
  const quoted = shipCart(data, config, discounted(first))
  const second = promoteLines(data, lines, config, quoted.amount)
  const consistent = shipCart(data, config, discounted(second)).amount === quoted.amount
  const promo = consistent ? second : first
  const taxCategory =
    quoted.options.find((o) => o.methodId === quoted.methodId)?.taxCategoryId ?? null
  // no selected method: fee 0 and shipping discount 0, an untaxed zero line
  const charged = quoted.amount - promo.shippingDiscount
  // the fee comes after the promotions: free delivery does not make paying at the door free
  const fee = data.paymentFee ?? 0
  const shipping = {
    ...quoted,
    amount: quoted.amount + fee,
    discount: promo.shippingDiscount,
    net: charged + fee,
    gross: charged + fee,
    ...(fee > 0 ? { paymentFee: fee } : {}),
  }
  const address = toAddress(data.cart.shippingAddress)
  const taxed = applyTax(config, address, lines, promo.lineDiscounts, shipping, taxCategory)
  const tip = tipOf(data.cart.tip, taxed.lines, data.cart.currency)
  return {
    currency: data.cart.currency,
    lines: taxed.lines,
    unavailable,
    promotions: promo.results,
    adjustments: promo.adjustments,
    shipping: taxed.shipping,
    ...sumTotals(taxed.lines, taxed.shipping, tip),
  }
}
