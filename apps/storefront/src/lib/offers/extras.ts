import type { UpsellItem } from "@openmers/contract/offers"
import { formatPrice } from "../money"
import type { VariantModel } from "../present"
import type { OfferOf } from "./loadOffers"
import type { OfferProduct } from "./offerProducts"

export type ExtraModel = {
  /** Its place in the settings. */
  index: number
  item: UpsellItem
  product: OfferProduct
  /** What can be bought of it, each with what it costs along with the product. */
  variants: { variant: VariantModel; price: number; priceText: string; wasText?: string }[]
}

const priceWith = ({ discount, bp, amount }: UpsellItem, unit: number) =>
  discount === "percent"
    ? unit - Math.round((unit * bp) / 10_000)
    : discount === "amount"
      ? Math.max(0, unit - amount)
      : unit

/** The extras that can be added beside a product: in stock, and nothing to be written on them. */
export function extrasOf(
  { config }: OfferOf<"upsell">,
  products: OfferProduct[],
  beside: string | null | undefined,
  shopCurrency: string,
  lang: string,
): ExtraModel[] {
  return config.items.flatMap((item, index) => {
    const product = products.find(({ id }) => id === item.product)
    if (!product || product.id === beside || product.personalization) return []
    const { currency } = product.price
    // an amount is in the shop's own currency only
    const off = item.discount === "amount" && currency !== shopCurrency
    const variants = product.variants.flatMap((variant) => {
      const rule = variant.quantityRule
      if (!variant.inStock || variant.price == null || (rule && rule.min > 1)) return []
      const price = off ? variant.price : priceWith(item, variant.price)
      const money = (amount: number) => formatPrice(amount, currency, lang)
      return [
        {
          variant,
          price,
          priceText: money(price),
          ...(price < variant.price ? { wasText: money(variant.price) } : {}),
        },
      ]
    })
    return variants.length > 0 ? [{ index, item, product, variants }] : []
  })
}
