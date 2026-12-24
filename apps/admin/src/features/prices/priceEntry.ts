import type { rpc } from "../../lib/api"
import { toMajorUnits, toMinorUnits } from "./money"

export type ListedPrice = Awaited<ReturnType<typeof rpc.admin.prices.list>>["items"][number]

/** One edited row, in major units as typed. */
export type PriceEntry = { amount: string; compareAt: string }

export type PriceChange = {
  variantPublicId: string
  amount: number
  compareAtAmount: number | null
}

const text = (minor: number | null, currency: string) =>
  minor === null ? "" : toMajorUnits(minor, currency)

export function toEntry(row: ListedPrice, currency: string): PriceEntry {
  return {
    amount: text(row.amount, currency),
    compareAt: text(row.compareAtAmount, currency),
  }
}

/** Splits the edited rows into prices to write, variants to clear and rows that cannot be read. */
export function readEntries(edited: Record<string, PriceEntry>, currency: string) {
  const items: PriceChange[] = []
  const cleared: string[] = []
  const invalid: string[] = []
  for (const [variantPublicId, entry] of Object.entries(edited)) {
    const before = entry.compareAt.trim()
    if (entry.amount.trim() === "") {
      // A price before the discount alone means the price was forgotten.
      ;(before === "" ? cleared : invalid).push(variantPublicId)
      continue
    }
    const amount = toMinorUnits(entry.amount, currency)
    const compareAtAmount = before === "" ? null : toMinorUnits(before, currency)
    if (amount === null || (before !== "" && compareAtAmount === null)) {
      invalid.push(variantPublicId)
    } else items.push({ variantPublicId, amount, compareAtAmount })
  }
  return { items, cleared, invalid }
}
