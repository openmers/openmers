import type { CartTotals } from "@openmers/core"

/** One row per promotion of the cart. Only one that applies by itself shows its name to the buyer. */
export function cartDiscounts(
  totals: Pick<CartTotals, "promotions">,
  promotions: readonly { id: number; name: string }[],
) {
  const names = new Map(promotions.map((promotion) => [promotion.id, promotion.name]))
  return totals.promotions
    .filter((one) => one.effective)
    .map(({ promotionId, code, discount }) => ({
      name: code ? null : (names.get(promotionId) ?? null),
      code: code ?? null,
      amount: discount,
    }))
}
