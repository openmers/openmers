import type { ShipLine, ShippingMethod } from "../types"

/** Sellable quantity per warehouse × variant (the caller provides it from a stock read). */
export type StockAt = (locationId: number, variantId: number) => number

/**
 * Store pickup eligibility (10-kargo §4, pure): the method's warehouse has sellable stock for each physical
 * item's quantity. Bundles/packs need `quantity × unitFactor` of their base variant (summed with
 * other lines on the same base); untracked variants always pass. The warehouse `pickup_enabled`
 * check lives in the caller's method list.
 */
export function pickupEligible(
  method: Pick<ShippingMethod, "pickupLocationId">,
  lines: readonly ShipLine[],
  stockAt: StockAt,
): boolean {
  const location = method.pickupLocationId
  if (location === null) return true
  const need = new Map<number, number>()
  for (const l of lines) {
    if (!l.physical || l.trackInventory === false) continue
    const id = l.baseVariantId ?? l.variantId
    need.set(id, (need.get(id) ?? 0) + l.quantity * (l.unitFactor ?? 1))
  }
  return [...need].every(([variantId, qty]) => stockAt(location, variantId) >= qty)
}
