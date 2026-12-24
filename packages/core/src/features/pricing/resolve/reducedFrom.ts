import { type ResolvePriceInput, resolvePrice, type SelectedPrice } from "./resolvePrice"

/** The price before the discount, when the price really is a lower one. */
export const reducedFrom = (price: { amount: number; compareAtAmount?: number | null }) =>
  price.compareAtAmount != null && price.compareAtAmount > price.amount
    ? price.compareAtAmount
    : null

/**
 * What the selected price was reduced from; `null` when it is not a discount. A sale list without a
 * "before" of its own is a discount from the usual price.
 */
export function priceBefore(price: SelectedPrice, input: ResolvePriceInput): number | null {
  const own = reducedFrom(price)
  if (own !== null || price.type !== "sale") return own
  const candidates = input.candidates.filter((c) => c.type === "base")
  const usual = resolvePrice({ ...input, candidates })
  return usual.ok
    ? reducedFrom({ amount: price.amount, compareAtAmount: usual.price.amount })
    : null
}
