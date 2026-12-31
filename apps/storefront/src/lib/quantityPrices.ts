import { formatPrice } from "./money"

/** What each piece costs from a quantity on; nothing for a variant with one price. */
export function quantityPrices(
  prices: readonly { minQty: number; amount: number }[],
  currency: string,
  lang: string,
): { quantityPrices?: { from: number; amount: number; priceText: string }[] } {
  const more = prices.filter((price) => price.minQty > 1)
  if (more.length === 0) return {}
  return {
    quantityPrices: more.map((price) => ({
      from: price.minQty,
      amount: price.amount,
      priceText: formatPrice(price.amount, currency, lang),
    })),
  }
}
