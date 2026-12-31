import {
  type BundleConfig,
  type BundleTier,
  bundleHolds,
  bundlePrice,
  setPriceOf,
} from "@openmers/contract/offers"
import { formatPrice } from "../money"
import type { ProductModel, VariantModel } from "../present"
import type { OfferOf } from "./loadOffers"
import type { OfferProduct } from "./offerProducts"

export type BundleOffer = OfferOf<"bundle">

/** The bundle offers of a product page: one that prices its quantity, then its sets and mixes. */
export function bundlesFor(offers: BundleOffer[], product: ProductModel) {
  const { id, collections } = product
  if (!id) return { quantity: undefined, others: [] }
  const mine = offers.filter(
    ({ config }) => config.tiers.length > 0 && bundleHolds(config, { id, collections }),
  )
  return {
    quantity: mine.find(({ config }) => config.mode === "quantity"),
    others: mine.filter(({ config }) => config.mode !== "quantity").slice(0, 3),
  }
}

/** What one piece costs when so many are bought, before the offer. */
export const unitAt = (variant: VariantModel, quantity: number): number | null =>
  variant.quantityPrices?.findLast(({ from }) => from <= quantity)?.amount ?? variant.price ?? null

/** An amount is in the shop's own currency only, so its choice is left out in another. */
export const fitsCurrency = ({ discount }: BundleTier, currency: string, shopCurrency: string) =>
  currency === shopCurrency || (discount !== "amount" && discount !== "price")

export type TierModel = {
  tier: BundleTier
  /** Its place in the settings. */
  index: number
  priceText: string
  wasText?: string
  eachText: string
  savedPercent: number
  selected: boolean
}

/** The choices of a quantity offer with what they cost for one variant. */
export function tierModels(
  { tiers }: Pick<BundleConfig, "tiers">,
  variant: VariantModel,
  currencies: { currency: string; shop: string },
  lang: string,
): TierModel[] {
  const money = (amount: number) => formatPrice(amount, currencies.currency, lang)
  const rows = tiers
    .map((tier, index) => ({ tier, index }))
    .filter(
      ({ tier }) =>
        fitsCurrency(tier, currencies.currency, currencies.shop) &&
        tier.quantity >= (variant.quantityRule?.min ?? 1) &&
        tier.quantity % (variant.quantityRule?.step ?? 1) === 0,
    )
    .sort((a, b) => a.tier.quantity - b.tier.quantity)
    .flatMap(({ tier, index }) => {
      const unit = unitAt(variant, tier.quantity)
      if (unit === null) return []
      // the pieces alone, so that a lower price from a quantity on shows as saved too
      const cost = (variant.price ?? unit) * tier.quantity
      const price = bundlePrice(tier, unit)
      return {
        tier,
        index,
        priceText: money(price),
        ...(price < cost ? { wasText: money(cost) } : {}),
        eachText: money(Math.round(price / tier.quantity)),
        savedPercent: cost > 0 ? Math.round((1 - price / cost) * 100) : 0,
        selected: tier.selected,
      }
    })
  const chosen = Math.max(
    0,
    rows.findIndex((row) => row.selected),
  )
  return rows.map((row, at) => ({ ...row, selected: at === chosen }))
}

/** What a set costs together; `null` while one of its products cannot be bought. */
export function setPrice(
  { items, tiers }: Pick<BundleConfig, "items" | "tiers">,
  products: OfferProduct[],
  shopCurrency: string,
  lang: string,
) {
  const parts = items.flatMap(({ product: id, quantity }) => {
    const product = products.find((one) => one.id === id)
    const variants =
      product?.variants.filter(({ inStock, price }) => inStock && price != null) ?? []
    return product && variants[0] && !product.personalization
      ? [{ product, quantity, variants, unit: variants[0].price ?? 0 }]
      : []
  })
  const [tier] = tiers
  const currency = parts[0]?.product.price.currency
  if (!currency || !tier || parts.length !== items.length) return null
  if (!fitsCurrency(tier, currency, shopCurrency)) return null
  const cost = parts.reduce((sum, { unit, quantity }) => sum + unit * quantity, 0)
  const price = setPriceOf(tier, cost)
  const money = (amount: number) => formatPrice(amount, currency, lang)
  return {
    tier,
    currency,
    parts: parts.map((part) => ({ ...part, priceText: money(part.unit * part.quantity) })),
    priceText: money(price),
    wasText: price < cost ? money(cost) : undefined,
    savedText: price < cost ? money(cost - price) : undefined,
  }
}
