import { type ApplyPromotionsResult, applyPromotions } from "../../../promotions"
import { allocateOrderDiscount } from "../../../tax"
import type { CartData, CartDraft } from "../../queries/cartData"
import type { CalcConfig, PricedLine } from "../types"
import { toAddress } from "./quoteShipping"

/**
 * Step 2 (05-sepet §2): condition -> action, discounts allocated to lines (`applyPromotions`).
 * The surcharge is already in the line amount, so promotions work on that total. `shipping` is
 * the selected method's fee, for shipping discounts.
 */
export function promoteLines(
  data: CartData,
  lines: readonly PricedLine[],
  config: CalcConfig,
  shipping: number,
): ApplyPromotionsResult {
  if (data.cart.draft) return agreedDiscount(data.cart.draft, lines)
  return applyPromotions({
    promotions: config.promotions,
    now: config.now,
    cart: {
      channelId: data.cart.channelId,
      currency: data.cart.currency,
      defaultCurrency: data.defaultCurrency,
      lines: lines
        .filter((l) => !l.gift)
        .map((l) => ({
          key: l.key,
          variantId: l.variantId,
          productId: l.productId,
          collectionIds: l.collectionIds,
          quantity: l.quantity,
          amount: l.amount,
          priceType: l.priceType,
          personalized: l.personalized,
        })),
      shipping,
      customerId: data.cart.customerId,
      customerGroupIds: config.customerGroupIds ?? [],
      companyId: data.cart.companyId,
      country: toAddress(data.cart.shippingAddress)?.country ?? null,
      couponCodes: data.cart.couponCodes,
      data: data.promoData,
    },
  })
}

/** A draft order takes the discount the shop typed in and no promotion or coupon. */
function agreedDiscount(draft: CartDraft, lines: readonly PricedLine[]): ApplyPromotionsResult {
  const subtotal = lines.reduce((n, l) => n + l.amount, 0)
  const { discount } = draft
  const wanted = !discount
    ? 0
    : discount.kind === "percent"
      ? Math.round((subtotal * discount.value) / 10_000)
      : discount.value
  const amount = Math.min(wanted, subtotal)
  const shares = allocateOrderDiscount(
    amount,
    lines.map((l) => l.amount),
  )
  const allocation = lines.map((l, i) => ({ lineKey: l.key, amount: shares[i] ?? 0 }))
  return {
    results: [],
    adjustments:
      amount > 0
        ? [{ target: "order", amount, allocation, promotionId: null, name: discount?.name ?? null }]
        : [],
    lineDiscounts: Object.fromEntries(allocation.map((a) => [a.lineKey, a.amount])),
    shippingDiscount: 0,
  }
}
