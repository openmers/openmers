import type { CartConfig, CartTier } from "@openmers/contract/offers"

export type CartProgress = {
  tiers: (CartTier & { reached: boolean })[]
  /** The next reward, and what is missing for it; `null` once all are reached. */
  next: { tier: CartTier; left: number } | null
  /** How far the bar is; every reward is the same stretch of it. */
  percent: number
}

/** `null` where the rewards cannot be shown: none, or amounts in another currency than the cart's. */
export function cartProgress(
  { basis, tiers }: Pick<CartConfig, "basis" | "tiers">,
  cart: { subtotal: number; quantity: number; currency: string },
  shopCurrency: string,
): CartProgress | null {
  if (tiers.length === 0 || (basis === "amount" && cart.currency !== shopCurrency)) return null
  const has = basis === "amount" ? cart.subtotal : cart.quantity
  const sorted = [...tiers].sort((a, b) => a.at - b.at)
  const nextIndex = sorted.findIndex(({ at }) => at > has)
  const tier = sorted[nextIndex]
  const before = sorted[nextIndex - 1]?.at ?? 0
  const share = tier ? nextIndex + (has - before) / (tier.at - before) : sorted.length
  return {
    tiers: sorted.map((item) => ({ ...item, reached: item.at <= has })),
    next: tier ? { tier, left: tier.at - has } : null,
    percent: Math.round((share / sorted.length) * 100),
  }
}
