import type { z } from "zod"
import type { PriceListType } from "../pricing/types"

/** Cart line (promotion view). Amount in minor units, line total (unit × quantity). */
export type PromoLine = {
  key: string
  variantId: number
  productId: number
  collectionIds?: readonly number[]
  quantity: number
  amount: number
  /** List type of the selected price; default promotions are not applied to a `contract` line. */
  priceType: PriceListType
  personalized?: boolean
}

export type PromoCart = {
  channelId: number
  /** Cart currency and the channel default currency; fixed amounts only apply when they match. */
  currency?: string
  defaultCurrency?: string
  lines: readonly PromoLine[]
  /** Shipping fee (the shipping discount is computed off this). */
  shipping: number
  customerId: number | null
  customerGroupIds: readonly number[]
  companyId: number | null
  /** Country of the delivery address, once it is known. */
  country?: string | null
  couponCodes: readonly string[]
  /** Values gathered in the cart data round trip via `requires` (`collectRequirements`). */
  data: Readonly<Record<string, unknown>>
}

/** The cart as seen by a condition: only promotion-eligible lines (`contract` filtered out). */
export type CartView = { cart: PromoCart; lines: readonly PromoLine[]; subtotal: number }

/** A condition is pure and synchronous; if it needs data it asks via `requires`, it never queries inside. */
export type ConditionDef<A = unknown> = {
  code: string
  args: z.ZodType<A>
  requires?: readonly string[]
  /** Args carry a minor-unit amount (no currency); see `CompiledPromotion.fixedAmount`. */
  fixedAmount?: boolean
  check(args: A, view: CartView): boolean
}

/** State seen by an action: the amount of lines and shipping **remaining** from earlier promotions. */
export type ActionState = {
  lines: readonly { line: PromoLine; remaining: number }[]
  shipping: number
}

/** Discount draft; amounts never exceed the remainder (the action clips, the applier checks again). */
export type Discount =
  | { target: "line"; lineKey: string; amount: number }
  | { target: "order"; amount: number; allocation: { lineKey: string; amount: number }[] }
  | { target: "shipping"; amount: number }

export type ActionDef<A = unknown> = {
  code: string
  args: z.ZodType<A>
  /** Args carry a minor-unit amount (no currency); see `CompiledPromotion.fixedAmount`. */
  fixedAmount?: boolean | ((args: A) => boolean)
  run(args: A, state: ActionState): Discount[]
}

/** `promotionId` is `null` for a discount the shop gave by hand on a draft order; `name` is its reason. */
export type Adjustment = Discount & { promotionId: number | null; name?: string | null }

/** Kinds of discounts a promotion can be told to go together with. */
export const DISCOUNT_CLASSES = ["product", "order", "shipping"] as const
export type DiscountClass = (typeof DISCOUNT_CLASSES)[number]

export type CompiledPromotion = {
  id: number
  publicId: string
  name: string
  priority: number
  startsAt: number | null
  endsAt: number | null
  couponCode: string | null
  /** Also usable with one of its one-time codes (`promotion_codes`). */
  uniqueCodes: boolean
  usageLimit: number | null
  perCustomerLimit: number | null
  /** Counter at compile time; display only (correctness lives in the reservation). */
  used: number
  stackable: boolean
  /** What it discounts, for `combinesWith`. */
  classes: readonly DiscountClass[]
  /** Kinds of discounts it goes together with; `null` = only `stackable` decides. */
  combinesWith: readonly DiscountClass[] | null
  applyToContract: boolean
  channelIds: ReadonlySet<number>
  conditions: readonly ((view: CartView) => boolean)[]
  actions: readonly ((state: ActionState) => Discount[])[]
  requires: readonly string[]
  /**
   * Some condition/action carries a minor-unit amount, implicitly in the channel default currency.
   * Such a promotion is skipped for carts in another currency; per-currency amounts need a schema field later.
   */
  fixedAmount?: boolean
}

/** Percentage (basis point) discount, half-up; `bigint` intermediate product. */
export function percentOf(amount: number, bp: number): number {
  return Number((2n * BigInt(amount) * BigInt(bp) + 10_000n) / 20_000n)
}
