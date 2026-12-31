import type { UpsellItem } from "@openmers/contract/offers"
import { formatPrice } from "../money"
import type { VariantModel } from "../present"
import { discounted } from "./discounted"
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
    const variants = product.variants.flatMap((variant) => {
      const rule = variant.quantityRule
      if (!variant.inStock || variant.price == null || (rule && rule.min > 1)) return []
      const price = discounted(item, variant.price, currency, shopCurrency)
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
