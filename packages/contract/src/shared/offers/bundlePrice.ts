/** A discount for so many pieces, see `bundleTier`; alone in a file so that a browser gets it without the rest. */
export type PricedTier = {
  quantity: number
  discount: "none" | "percent" | "amount" | "price" | "free"
  bp: number
  amount: number
  price: number
  free: number
}

/** What the pieces of a choice cost together, the way the shop's discounts work it out. */
export function bundlePrice(tier: PricedTier, unit: number): number {
  const cost = unit * tier.quantity
  switch (tier.discount) {
    case "percent":
      return cost - Number((2n * BigInt(cost) * BigInt(tier.bp) + 10_000n) / 20_000n)
    case "amount":
      return Math.max(0, cost - tier.amount * tier.quantity)
    case "price":
      return Math.min(cost, tier.price)
    case "free":
      return cost - unit * Math.min(tier.free, tier.quantity)
    default:
      return cost
  }
}

/** What a whole set costs that would cost `cost`; a free piece says nothing about a set. */
export const setPriceOf = (tier: PricedTier, cost: number): number =>
  tier.discount === "free" ? cost : bundlePrice({ ...tier, quantity: 1 }, cost)
