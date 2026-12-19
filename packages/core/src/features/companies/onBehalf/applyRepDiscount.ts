export type RepDiscountResult = { ok: true; amount: number } | { ok: false; maxAmount: number }

const isCount = (n: number) => Number.isSafeInteger(n) && n >= 0

/** Sales-rep discount in minor units, capped at `maxPercent` of the order subtotal (whole percent). */
export function applyRepDiscount(
  subtotal: number,
  requestedAmount: number,
  maxPercent: number,
): RepDiscountResult {
  if (!isCount(subtotal) || !isCount(maxPercent)) return { ok: false, maxAmount: 0 }
  const product = BigInt(subtotal) * BigInt(maxPercent)
  const maxAmount = Number(product / 100n)
  if (!isCount(requestedAmount) || requestedAmount > maxAmount) return { ok: false, maxAmount }
  return { ok: true, amount: requestedAmount }
}
