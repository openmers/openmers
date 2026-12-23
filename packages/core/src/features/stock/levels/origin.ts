import { auditActorOf } from "../../catalog/products/types"
import { type StockCtx, StockError } from "../types"

/** Why a person changed the stock; shown in the variant's stock history. */
export const stockReasons = [
  "correction",
  "count",
  "received",
  "returned",
  "damaged",
  "lost",
  "giveaway",
  "other",
] as const
export type StockReason = (typeof stockReasons)[number]

export const STOCK_NOTE_MAX = 300

export type StockOrigin = { reason?: StockReason; note?: string }

/** Reason, note and actor columns of a manual `stock_movements` row. */
export function originColumns(ctx: StockCtx, input: StockOrigin) {
  if (input.reason !== undefined && !stockReasons.includes(input.reason)) {
    throw new StockError("INVALID_INPUT", "unknown stock reason")
  }
  const note = input.note?.trim() || null
  if (note !== null && note.length > STOCK_NOTE_MAX) {
    throw new StockError("INVALID_INPUT", `note is longer than ${STOCK_NOTE_MAX} characters`)
  }
  const actor = auditActorOf(ctx)
  return {
    reason: input.reason ?? null,
    note,
    actorType: actor.type,
    actorId: actor.id ?? null,
  }
}
