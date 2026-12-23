import type { stockOrders } from "@openmers/db"
import { StockError } from "../types"

export type StockOrderKind = (typeof stockOrders.$inferSelect)["kind"]
export type StockOrderStatus = (typeof stockOrders.$inferSelect)["status"]

/** Lines in one order: every line adds a few statements to one write. */
export const STOCK_ORDER_MAX_ITEMS = 100

export const stockOrderNumber = (kind: StockOrderKind, seq: number) =>
  `${kind === "transfer" ? "TR" : "PO"}-${seq}`

/** Trimmed text or `null` when empty; too long is refused. */
export function optionalText(value: string | null | undefined, what: string, max = 200) {
  const text = value?.trim() || null
  if (text !== null && text.length > max) {
    throw new StockError("INVALID_INPUT", `${what} is longer than ${max} characters`)
  }
  return text
}
