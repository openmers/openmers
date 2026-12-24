/** The price before the discount, when the price really is a lower one. */
export const reducedFrom = (price: { amount: number; compareAtAmount?: number | null }) =>
  price.compareAtAmount != null && price.compareAtAmount > price.amount
    ? price.compareAtAmount
    : null
