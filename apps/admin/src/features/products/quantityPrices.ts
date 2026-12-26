import { m } from "../../paraglide/messages.js"
import { toMajorUnits, toMinorUnits } from "../prices/money"

/** One price from a quantity on, as typed. */
export type TierRow = { id: string; from: string; price: string }
export type StoredTier = { minQty: number; amount: number }

export function toTierRows(stored: readonly StoredTier[], currency: string): TierRow[] {
  return [...stored]
    .sort((a, b) => a.minQty - b.minQty)
    .map((tier) => ({
      id: String(tier.minQty),
      from: String(tier.minQty),
      price: toMajorUnits(tier.amount, currency),
    }))
}

export type TierChanges = { set: StoredTier[]; cleared: number[] }

/** What a save has to write, or why it cannot. */
export function tierChanges(
  rows: readonly TierRow[],
  stored: readonly StoredTier[],
  currency: string,
): TierChanges | { problem: string } {
  const wanted = new Map<number, number>()
  for (const row of rows) {
    const from = Number(row.from)
    if (!Number.isSafeInteger(from) || from < 2)
      return { problem: m.a_quantity_price_starts_at_2() }
    if (wanted.has(from)) return { problem: m.each_quantity_can_have_one_price() }
    const amount = toMinorUnits(row.price, currency)
    if (amount === null) return { problem: m.enter_a_valid_price_in_every_changed_row() }
    wanted.set(from, amount)
  }
  const before = new Map(stored.map((tier) => [tier.minQty, tier.amount]))
  return {
    set: [...wanted].flatMap(([minQty, amount]) =>
      before.get(minQty) === amount ? [] : [{ minQty, amount }],
    ),
    cleared: [...before.keys()].filter((minQty) => !wanted.has(minQty)),
  }
}
