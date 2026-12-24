import { RpcError } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/**
 * Pure helpers for the order amendment panel: build contract edits from the local rows, tell a
 * fresh preview from an outdated one, and read the server's refusal message verbatim.
 */

export type AmendEdit =
  | { kind: "quantity"; lineId: string; quantity: number }
  | { kind: "remove"; lineId: string }
  | { kind: "add"; variantId: string; quantity: number }

/** A variant the admin picked to add, with the display fields the preview has not resolved yet. */
export type AmendmentAddition = {
  variantId: string
  name: string
  sku: string | null
  quantity: number
}

type AmendmentPrices = { quantity: number; unitPriceNet: number; unitPriceGross: number }
export type AmendmentSplit = { net: number; tax: number; gross: number }

export type AmendmentBlocker = {
  code:
    | "ORDER_NOT_PLACED"
    | "LINE_NOT_FOUND"
    | "UNKNOWN_VARIANT"
    | "INVALID_QUANTITY"
    | "LINE_SHIPPED"
    | "BELOW_SHIPPED"
    | "ORDER_HAS_DISCOUNTS"
    | "TOTAL_BELOW_HELD"
    | "EMPTY_ORDER"
    | "ADD_MULTI_UNIT"
    | "INSUFFICIENT_STOCK"
    | "LINE_HAS_DOWNLOADS"
    | "MULTIPLE_TAX_ROWS"
    | "LINE_FULFILLED"
    | "LINE_MULTI_UNIT"
    | "STOCK_NOT_RESERVED"
    | "RESERVATION_INSUFFICIENT"
  lineId?: string
  variantId?: string
  state?: string
  quantity?: number
  shippedQuantity?: number
}

export type AmendmentLine = {
  lineId: string | null
  variantId: string
  name: string
  sku: string | null
  change: "unchanged" | "increased" | "decreased" | "removed" | "added"
  before: AmendmentPrices | null
  after: AmendmentPrices | null
  beforeAmount: AmendmentSplit | null
  afterAmount: AmendmentSplit | null
}

export type AmendmentPreview = {
  currency: string
  state: string
  version: number
  lines: AmendmentLine[]
  totals: { before: AmendmentSplit; after: AmendmentSplit }
  stockDelta: { variantId: string; units: number }[]
  blockers: AmendmentBlocker[]
}

export type AmendableLine = { id: string; quantity: number }

const MAX_QUANTITY = 1_000_000

/** Clamps a typed quantity into the contract range; empty or bad input becomes one unit. */
export function normalizeQuantity(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(MAX_QUANTITY, Math.max(1, Math.trunc(value)))
}

/** Contract edits for the rows the admin changed plus any picked additions. */
export function buildEdits(
  lines: readonly AmendableLine[],
  quantities: Readonly<Record<string, number>>,
  removed: Readonly<Record<string, boolean>>,
  additions: readonly AmendmentAddition[] = [],
): AmendEdit[] {
  const edits: AmendEdit[] = []
  for (const line of lines) {
    if (removed[line.id]) {
      edits.push({ kind: "remove", lineId: line.id })
      continue
    }
    const quantity = normalizeQuantity(quantities[line.id] ?? line.quantity)
    if (quantity !== line.quantity) {
      edits.push({ kind: "quantity", lineId: line.id, quantity })
    }
  }
  for (const addition of additions) {
    edits.push({
      kind: "add",
      variantId: addition.variantId,
      quantity: normalizeQuantity(addition.quantity),
    })
  }
  return edits
}

/** Stable identity of an edit list, keyed by its line id or, for additions, its variant id. */
export function editSignature(edits: readonly AmendEdit[]): string {
  const canonical = edits
    .map((edit) => ({
      key: edit.kind === "add" ? edit.variantId : edit.lineId,
      body:
        edit.kind === "remove"
          ? { kind: edit.kind, lineId: edit.lineId }
          : edit.kind === "add"
            ? { kind: edit.kind, variantId: edit.variantId, quantity: edit.quantity }
            : { kind: edit.kind, lineId: edit.lineId, quantity: edit.quantity },
    }))
    .sort((left, right) => left.key.localeCompare(right.key))
    .map((entry) => entry.body)
  return JSON.stringify(canonical)
}

/** Shows only the lines the preview actually changed. */
export function changedLines(preview: AmendmentPreview): AmendmentLine[] {
  return preview.lines.filter((line) => line.change !== "unchanged")
}

const BLOCKER_TEXT: Record<AmendmentBlocker["code"], string> = {
  ORDER_NOT_PLACED: m.only_a_placed_order_can_be_edited(),
  LINE_NOT_FOUND: m.an_edited_line_no_longer_exists(),
  UNKNOWN_VARIANT: m.the_selected_variant_is_unknown(),
  INVALID_QUANTITY: m.a_quantity_is_outside_the_allowed_range(),
  LINE_SHIPPED: m.a_shipped_line_cannot_be_changed(),
  BELOW_SHIPPED: m.the_quantity_is_below_the_shipped_quantity(),
  ORDER_HAS_DISCOUNTS: m.the_order_has_discounts_adjust_them_before_editing(),
  TOTAL_BELOW_HELD: m.the_new_total_is_below_the_amount_already(),
  EMPTY_ORDER: m.an_order_needs_at_least_one_line_cancel(),
  ADD_MULTI_UNIT: m.a_bundle_or_multi_unit_variant_cannot_be(),
  INSUFFICIENT_STOCK: m.there_is_not_enough_sellable_stock(),
  LINE_HAS_DOWNLOADS: m.a_line_with_granted_downloads_cannot_be_removed(),
  MULTIPLE_TAX_ROWS: m.a_line_with_several_tax_rows_cannot_be(),
  LINE_FULFILLED: m.a_line_with_fulfillments_cannot_be_changed(),
  LINE_MULTI_UNIT: m.a_bundle_or_multi_unit_line_cannot_be(),
  STOCK_NOT_RESERVED: m.the_orders_stock_is_no_longer_held_by(),
  RESERVATION_INSUFFICIENT: m.the_reservation_does_not_cover_the_change(),
}

/** Human sentence for one server blocker. */
export function blockerText(blocker: AmendmentBlocker): string {
  return BLOCKER_TEXT[blocker.code] ?? blocker.code
}

/**
 * The API's own refusal text, verbatim. The API can refuse an apply for reasons the preview does
 * not report (a stale version, stock won in a race), so this text must reach the admin unchanged.
 */
export function serverMessage(error: unknown): string {
  if (error instanceof RpcError) return error.message
  return toApiError(error).message
}
