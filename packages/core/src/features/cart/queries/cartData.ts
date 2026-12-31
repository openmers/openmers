import type { SetPart } from "../../../lib/setParts"
import type { PriceCandidate } from "../../pricing"
import type { ShippingOptions } from "../../shipping"
import type { PersonalizationValue } from "../personalization/schema"

/** Cart address (generic keys, 02-ticaret `carts.shipping_address`). */
export type CartAddress = Record<string, unknown>

export type CartRow = {
  id: number
  publicId: string
  channelId: number
  customerId: number | null
  companyId: number | null
  status: string
  currency: string
  shippingAddress: CartAddress | null
  billingAddress: CartAddress | null
  shippingMethodId: number | null
  couponCodes: string[]
  email: string | null
  version: number
  tip?: CartTip | null
  /** Set on the cart of a draft order. */
  draft?: CartDraft | null
  approval?: CartApproval | null
}

/** An order a company's approver was asked about: what they saw and what they answered. */
export type CartApproval = {
  companyId: number
  requestedAt: number
  /** Language of the buyer, for the mail with the answer. */
  lang: string
  note: string | null
  total: number
  currency: string
  lines: {
    variant: string
    lineKey: string
    name: string
    sku: string
    quantity: number
    amount: number
  }[]
  decision?: { approved: boolean; at: number; by: number; reason: string | null }
}

/** A share of the discounted items, or an amount that only counts in its own currency. */
export type CartTip = { percent: number } | { amount: number; currency: string }

/** What the shop agreed for an order it prepared; the cart's lines carry their agreed prices. */
export type CartDraft = {
  /** `value` in basis points (percent) or minor units (amount). */
  discount?: { kind: "percent" | "amount"; value: number; name: string | null } | null
  /** Agreed fee of the chosen shipping method. */
  shippingAmount?: number | null
}

export type CartLineData = {
  id: number
  variantId: number
  variantPublicId: string
  /** Product name in the request language (channel default fallback), resolved in the line query. */
  name: string
  sku: string
  productId: number
  /** Active collection memberships of the variant (promotion collection filters). */
  collectionIds?: number[]
  /** Public ids of the same collections. */
  collections?: string[]
  quantity: number
  /** Variant minimum order quantity (`min_order_qty`); `null`/absent means no minimum. */
  minOrderQty?: number | null
  /** Variant order multiple (`order_multiple`); `null`/absent means any quantity. */
  orderMultiple?: number | null
  lineKey: string
  personalization: PersonalizationValue | null
  customFields: Record<string, unknown> | null
  /** Raw definitions (`effectiveDefinition` input). */
  productPersonalization: unknown
  variantPersonalization: unknown
  taxCategoryId: number
  physical: boolean
  trackInventory: boolean
  /** A bundle/pack sells from this variant's stock, `unitFactor` units per item. */
  baseVariantId?: number | null
  unitFactor?: number
  /** Components when the variant is a set; they are reserved instead of the variant. */
  parts?: SetPart[] | null
  /** Agreed unit price and name of a draft order's line; 0 on a gift in any other cart. */
  customPrice?: number | null
  customName?: string | null
  /** Given by the shop, see `settleGifts`. */
  gift?: boolean
  weight: number | null
  length: number | null
  width: number | null
  height: number | null
  /**
   * `false`: the product is not active, deleted, or not in the cart's channel (`NOT_SELLABLE`).
   * Absent counts as sellable.
   */
  sellable?: boolean
}

/** Price candidate + the list's tax-inclusive flag (for the tax step). */
/** Tax category of a line that is never taxed: a gift card is money, taxed when it is spent. */
export const UNTAXED = 0

export type CartPrice = PriceCandidate & { variantId: number; includesTax: boolean }

/** Sellable stock in the channel's locations; lower `priority` first. */
export type CartStock = {
  variantId: number
  locationId: number
  /** May go below what is there when the variant is sold on backorder; `backorder` is that part. */
  sellable: number
  backorder?: number
  priority: number
  /** Every channel linked to this warehouse (low-stock alerts on reserve). */
  channels?: number[]
}

/** `calculate`'s database input (at most two rounds, `loadCartData`). */
export type CartData = {
  cart: CartRow
  lines: CartLineData[]
  prices: CartPrice[]
  stock: CartStock[]
  /** Promotion `requires` values (`PromoCart.data`). */
  promoData: Record<string, unknown>
  /** Channel minimum order amounts (currency -> minor units); `null`/absent means no minimum. */
  minOrderAmounts?: Record<string, number> | null
  /** Channel default currency (promotion fixed amounts are in it); absent skips the currency check. */
  defaultCurrency?: string
  /** Fee of the chosen payment method (cash on delivery); charged and taxed with the delivery. */
  paymentFee?: number
  /** Package weight, delivery rules and estimates of the channel. */
  shippingOptions?: ShippingOptions
  /** Channel default shipping zone id; used by shipping only while the cart has no address. */
  defaultShippingZoneId?: number | null
}
