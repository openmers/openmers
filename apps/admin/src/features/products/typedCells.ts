import { m } from "../../paraglide/messages.js"
import { toMinorUnits } from "../prices/money"
import { parseCount } from "./priceStock"
import type { Carry } from "./variants/useVariantDrafts"

/** Prices and stock as typed, by variant and column. */
export type Typed = Record<string, string>

export const cell = (variant: string, column: string) => `${variant}:${column}`

/** The typed cells of all other variants. */
export const without = (typed: Typed, variants: string[]) =>
  Object.fromEntries(
    Object.entries(typed).filter(([key]) => !variants.includes(key.slice(0, key.indexOf(":")))),
  )

/** Column of the price before a discount in this list. */
export const beforeColumn = (list: string) => `${list}#before`

/** A line of the stock file. */
export const stockLine = (sku: string, location: string, count: number) =>
  `"${sku.replace(/"/g, '""')}",${location},${count}`

/** Gives variants what was typed for others; stock only where one takes the other's place. */
export function carried(
  typed: Typed,
  moves: readonly Carry[],
  locations: readonly { publicId: string }[],
): Typed {
  const next = { ...typed }
  for (const { from, to, whole } of moves) {
    for (const [key, value] of Object.entries(typed)) {
      if (!key.startsWith(`${from}:`)) continue
      const column = key.slice(from.length + 1)
      if (!whole && locations.some(({ publicId }) => publicId === column)) continue
      next[cell(to.publicId, column)] = value
    }
  }
  return next
}

/** Why what was typed for these variants cannot be written. */
export function typedProblem(
  typed: Typed,
  variantIds: readonly string[],
  columns: {
    lists: readonly { publicId: string; currency: string }[]
    locations: readonly { publicId: string }[]
  },
): string | null {
  for (const id of variantIds) {
    for (const { publicId, currency } of columns.lists) {
      const price = typed[cell(id, publicId)] ?? ""
      const before = typed[cell(id, beforeColumn(publicId))] ?? ""
      if (!price.trim() && !before.trim()) continue
      const wrong = (value: string) => toMinorUnits(value, currency) === null
      if (wrong(price) || (before.trim() && wrong(before))) {
        return m.enter_a_valid_price_in_every_changed_row()
      }
    }
    for (const { publicId } of columns.locations) {
      if (parseCount(typed[cell(id, publicId)] ?? "0") === null) {
        return m.stock_must_be_a_whole_number_zero_or()
      }
    }
  }
  return null
}
