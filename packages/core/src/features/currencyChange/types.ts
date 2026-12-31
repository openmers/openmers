import type { PricingCtx } from "../pricing"

/** `ctx.channel` is the channel whose currency changes. */
export type CurrencyChangeCtx = PricingCtx

export type CurrencyItemKind =
  | "shipping"
  | "payment"
  | "promotion"
  | "offer"
  | "deliveryRule"
  | "returns"
  | "collection"
  | "minOrder"

/** Something that holds amounts in the channel's default currency. */
export type CurrencyItem = {
  kind: CurrencyItemKind
  id: string
  name: string
  /** Minor units of the old currency. */
  before: number[]
  /** Minor units of the new one; `null` while a rate is missing. */
  after: number[] | null
  /** The amounts in the new currency had been typed in already, so no rate is used. */
  typed: boolean
  /** Another channel uses it too, so its amounts cannot change with this one. */
  shared: boolean
}

export type CurrencyChangePlan = {
  from: string
  to: string
  /** One unit of `from` in `to`: the one given, or else the daily rate. */
  rate: number | null
  /** Day of the daily rate; `null` when the rate was given. */
  rateDay: string | null
  /** An amount has to be converted, or prices can be filled in. */
  needsRate: boolean
  version: number
  /** Base price list in the new currency; `null`: one is made. */
  priceList: { id: string; name: string; follows: boolean } | null
  /** Variants that have a price today but none in the new currency; the first ones by name. */
  missing: { count: number; items: { productId: string; name: string; sku: string }[] }
  items: CurrencyItem[]
  /** Sale and agreed lists in the old currency: buyers in the new one do not get them. */
  otherLists: string[]
  /** What taking the old currency out of the shop touches. */
  removal: { markets: string[]; giftCards: number; storeCredits: number }
}
