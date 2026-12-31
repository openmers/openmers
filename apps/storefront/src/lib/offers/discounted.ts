type Off = { discount: "none" | "percent" | "amount"; bp: number; amount: number }

/** One piece with what a sales tool takes off; an amount is in the shop's own currency only. */
export function discounted(
  { discount, bp, amount }: Off,
  price: number,
  currency: string,
  shopCurrency: string,
): number {
  if (discount === "percent") return price - Math.round((price * bp) / 10_000)
  if (discount === "amount" && currency === shopCurrency) return Math.max(0, price - amount)
  return price
}
