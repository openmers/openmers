import { m } from "../paraglide/messages.js"
import type { ShopClient } from "./api"
import { wasText } from "./money"
import { ownValue } from "./ownValue"
import { type PersonalizationLine, personalizationLines } from "./personalizationValues"
import { formatPrice, type ImageModel } from "./present"
import { keepsQuantityRule, type QuantityRule, quantityRuleText } from "./quantityRule"
import { requestMarket } from "./requestHost"
import { buildPath } from "./routes"
import { cartEvent, type ShopEvent } from "./shopEvents"

export type CartData = NonNullable<Awaited<ReturnType<ShopClient["cart"]["get"]>>["cart"]>

// Presentation model for the cart page: money is rendered here, the template only prints strings.

export type CartLineModel = {
  variant: string
  lineKey: string
  name: string
  sku: string
  /** The product page with this variant chosen; `null` once it left the shop. */
  href: string | null
  image: ImageModel | null
  quantity: number
  /** Given by the shop; it goes when the cart no longer earns it. */
  gift: boolean
  /** What may be ordered of it, where not every quantity can; `broken`: this quantity cannot. */
  quantityRule: (QuantityRule & { text: string; broken: boolean }) | null
  personalization: PersonalizationLine[]
  unitPriceText: string
  /** The price before a discount. */
  wasText?: string
  lineTotalText: string
  available: boolean
}
/** `used`: it takes something off this cart. */
export type CartCouponModel = { code: string; used: boolean }
export type CartDiscountModel = { label: string; amountText: string }
export type CartTotalsModel = {
  subtotalText: string
  discountText: string
  shippingText: string
  /** Tax charged on top of the rows above; `null` where prices include it. */
  taxAddedText: string | null
  /** Tax already inside the total; `null` when there is none. */
  taxIncludedText: string | null
  /** `null` without a tip. */
  tipText: string | null
  totalText: string
  /** Raw minor units for client-side checkout previews. */
  discountMinor: number
  totalMinor: number
}
export type CartModel = {
  lines: CartLineModel[]
  coupons: CartCouponModel[]
  /** What makes up the discount, one row each. */
  discounts: CartDiscountModel[]
  totals: CartTotalsModel
  /** An order the shop prepared; its items and prices are fixed. */
  prepared: boolean
  event: ShopEvent
}

/** `shop.cart.get` data → cart page model; `null` is the empty state. */
export function toCartModel(
  data: CartData | null,
  lang: string,
  defaultLang = lang,
): CartModel | null {
  if (!data) return null
  const money = (minor: number) => formatPrice(minor, data.currency, lang)
  return {
    lines: data.lines.map((line) => ({
      variant: line.variant,
      lineKey: line.lineKey,
      name: line.name,
      sku: line.sku,
      href: line.slug
        ? `${buildPath({ lang, section: "products", slug: line.slug }, defaultLang)}?variant=${encodeURIComponent(line.variant)}`
        : null,
      image: line.thumb ? { src: line.thumb.url, srcset: line.thumb.srcset, alt: line.name } : null,
      quantity: line.quantity,
      gift: line.gift === true,
      quantityRule: line.quantityRule
        ? {
            ...line.quantityRule,
            text: quantityRuleText(line.quantityRule),
            broken: !keepsQuantityRule(line.quantity, line.quantityRule),
          }
        : null,
      personalization: personalizationLines(line.personalization, line.images, line.labels),
      unitPriceText: line.gift
        ? m.offer_free()
        : line.available && line.unitPrice !== null
          ? money(line.unitPrice)
          : "—",
      ...wasText(line.unitPriceBefore, data.currency, lang),
      lineTotalText: line.available && line.amount !== null ? money(line.amount) : "—",
      available: line.available,
    })),
    prepared: data.prepared,
    event: cartEvent(data, "cart_viewed"),
    coupons: data.couponCodes.map((code) => ({
      code,
      used: data.discounts.some((one) => one.code === code.toUpperCase()),
    })),
    discounts: data.discounts.flatMap(({ name, code, amount }) => {
      const label = code ?? name
      return label ? [{ label, amountText: money(amount) }] : []
    }),
    totals: {
      subtotalText: money(data.totals.subtotal),
      discountText: money(data.totals.discount),
      shippingText:
        data.needsShipping && data.shippingMethod === null
          ? "Not chosen yet"
          : money(data.totals.shipping),
      taxAddedText: data.totals.taxAdded > 0 ? money(data.totals.taxAdded) : null,
      taxIncludedText:
        data.totals.tax > data.totals.taxAdded
          ? money(data.totals.tax - data.totals.taxAdded)
          : null,
      tipText: data.totals.tip > 0 ? money(data.totals.tip) : null,
      totalText: money(data.totals.gross),
      discountMinor: data.totals.discount,
      totalMinor: data.totals.gross,
    },
  }
}

/** Known failure codes from `runCartAction`; query text is never echoed, unknown codes get a generic line. */
const CART_ERROR_MESSAGES: Record<string, string> = {
  add_failed: "Could not add the item to your cart.",
  update_failed: "Could not update the cart.",
  remove_failed: "Could not remove the item.",
  coupon_failed: "That coupon code was not accepted.",
  personalization_failed: "Check the personalization fields and try again.",
  quantity_limit: "This shop sells a limited number of this item per order.",
  invalid_quantity: "Enter a quantity between 1 and 9999.",
  unknown_action: "That cart action is not supported.",
}

export function cartErrorMessage(code: string | null): string | null {
  if (!code) return null
  return ownValue(CART_ERROR_MESSAGES, code) ?? "Something went wrong. Please try again."
}

/**
 * "Buy again" outcome encoded in the cart URL after the reorder redirect: tells the shopper which
 * order lines could not be re-added (gone, inactive, out of stock or invalid personalization).
 */
export function reorderNotice(searchParams: URLSearchParams): string | null {
  if (searchParams.get("reordered") !== "1") return null
  // Only a count travels in the URL: free text there would let a crafted link write the notice.
  const skipped = Number(searchParams.get("skipped"))
  if (!Number.isInteger(skipped) || skipped < 1) return m.items_from_your_order_were_added_to_your()
  return m.items_from_your_order_could_not_be_added({ count: Math.min(skipped, 999) })
}

/** Shown when the selected market currency differs from a cart that keeps its own currency. */
export function marketCartNotice(
  cartCurrency: string | null,
  marketCurrency: string | undefined,
): string | null {
  if (!cartCurrency || !marketCurrency || cartCurrency === marketCurrency) return null
  return m.your_cart_is_in_pick_a_market_at({ currency: cartCurrency })
}

/** Cart page notice: market currency mismatch, plus any reorder outcome from the URL. */
export function cartPageNotice(
  searchParams: URLSearchParams,
  cartCurrency: string | null,
): string | null {
  const market = requestMarket.getStore()?.currency
  return (
    [marketCartNotice(cartCurrency, market), reorderNotice(searchParams)]
      .filter(Boolean)
      .join(" ") || null
  )
}
