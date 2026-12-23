import type { StockLine } from "../../stock"
import { OrderError } from "../types"
import type { AmendmentFacts } from "./amendmentFacts"
import { keyOf } from "./amendmentStock"
import type { AmendmentBlocker, AmendmentPreview } from "./types"

export { stockGuard, stockStatements } from "./amendmentStock"

export type AmendmentPlan = {
  /** Location of each `added` preview line, in preview order; `null` when stock is not tracked. */
  addedLocations: (number | null)[]
  reserve: StockLine[]
  release: StockLine[]
  /** Reservation allocation after the amendment, so cancellation releases the amended stock. */
  allocation: StockLine[]
}

/** Refusals shared by the preview and the apply path; `plan` stays `null` while any is present. */
export type AmendmentEvaluation = {
  blockers: AmendmentBlocker[]
  plan: AmendmentPlan | null
}

const refuse = (message: string): never => {
  throw new OrderError("CONFLICT", `amendment refused: ${message}`)
}

/** The apply path's refusal sentence for one evaluation blocker. */
export function amendmentRefusalMessage(blocker: AmendmentBlocker): string {
  switch (blocker.code) {
    case "ORDER_HAS_DISCOUNTS":
      return "the order has discounts"
    case "TOTAL_BELOW_HELD":
      return "the new total is below the captured or authorized amount"
    case "UNKNOWN_VARIANT":
      return "unknown variant"
    case "LINE_NOT_FOUND":
      return "line not found"
    case "ADD_MULTI_UNIT":
      return "multi-unit or bundle variants cannot be added"
    case "INSUFFICIENT_STOCK":
      return "insufficient stock"
    case "LINE_HAS_DOWNLOADS":
      return "a line with granted downloads cannot be removed"
    case "MULTIPLE_TAX_ROWS":
      return "lines with several tax rows cannot be changed"
    case "LINE_FULFILLED":
      return "a line with fulfillments cannot be changed"
    case "LINE_MULTI_UNIT":
      return "multi-unit or bundle lines cannot be changed"
    case "STOCK_NOT_RESERVED":
      return "the order's stock is not held by its reservation"
    case "RESERVATION_INSUFFICIENT":
      return "the reservation does not cover the change"
    default:
      return blocker.code
  }
}

/**
 * The one rule set the preview and the apply path share: refusals the line builder cannot see, then
 * the stock plan. Anything whose totals or stock this command would get wrong is refused instead of
 * recalculated: discounts, a total below the captured or authorized money, bundle/multi-unit lines,
 * removing lines with downloads, lines with several tax rows or any fulfillment, and stock held
 * outside the reservation (late settlement).
 */
export function evaluateAmendment(
  facts: AmendmentFacts,
  preview: AmendmentPreview,
): AmendmentEvaluation {
  const blockers: AmendmentBlocker[] = []
  if (facts.adjustments > 0) blockers.push({ code: "ORDER_HAS_DISCOUNTS" })
  const newGross = facts.totalGross + preview.totals.after.gross - preview.totals.before.gross
  // capture defaults to the full authorization and lowering below settled money needs a refund
  if (newGross < facts.held) blockers.push({ code: "TOTAL_BELOW_HELD" })

  const deltas = new Map<string, StockLine>()
  const bump = (variantId: number, locationId: number, quantity: number) => {
    const key = keyOf(variantId, locationId)
    const prev = deltas.get(key)?.quantity ?? 0
    deltas.set(key, { variantId, locationId, quantity: prev + quantity })
  }
  const addedLocations: (number | null)[] = []

  for (const line of preview.lines) {
    if (line.change === "unchanged") continue
    if (line.change === "added") {
      const variant = facts.variants.get(line.variantId)
      if (!variant) {
        blockers.push({ code: "UNKNOWN_VARIANT", variantId: line.variantId })
        continue
      }
      if (!variant.trackInventory) {
        addedLocations.push(null)
        continue
      }
      if (variant.unitFactor !== 1 || variant.baseVariantId !== null || variant.isSet) {
        blockers.push({ code: "ADD_MULTI_UNIT", variantId: line.variantId })
        continue
      }
      const quantity = line.after?.quantity ?? 0
      const at = facts.locations.find(
        (level) =>
          level.variantId === variant.id &&
          level.sellable -
            Math.max(0, deltas.get(keyOf(variant.id, level.locationId))?.quantity ?? 0) >=
            quantity,
      )
      if (!at) {
        blockers.push({ code: "INSUFFICIENT_STOCK", variantId: line.variantId })
        continue
      }
      addedLocations.push(at.locationId)
      bump(variant.id, at.locationId, quantity)
      continue
    }
    const lineId = line.lineId ?? ""
    const stored = line.lineId ? facts.lines.get(line.lineId) : undefined
    if (!stored) {
      blockers.push({ code: "LINE_NOT_FOUND", lineId })
      continue
    }
    if (line.change === "removed" && stored.entitlementRows > 0) {
      blockers.push({ code: "LINE_HAS_DOWNLOADS", lineId })
      continue
    }
    if (stored.taxRows > 1) {
      blockers.push({ code: "MULTIPLE_TAX_ROWS", lineId })
      continue
    }
    // a cancelled fulfillment returns stock to on-hand, not to the reservation
    if (stored.fulfillmentRows > 0) {
      blockers.push({ code: "LINE_FULFILLED", lineId })
      continue
    }
    if (stored.locationId === null) continue
    if (stored.unitFactor !== 1 || stored.baseVariantId !== null || stored.isSet) {
      blockers.push({ code: "LINE_MULTI_UNIT", lineId })
      continue
    }
    const delta = (line.after?.quantity ?? 0) - (line.before?.quantity ?? 0)
    if (delta > 0) {
      const level = facts.locations.find(
        (item) => item.variantId === stored.variantId && item.locationId === stored.locationId,
      )
      const taken = deltas.get(keyOf(stored.variantId, stored.locationId))?.quantity ?? 0
      if (level && level.sellable - Math.max(0, taken) < delta) {
        blockers.push({ code: "INSUFFICIENT_STOCK", variantId: line.variantId })
        continue
      }
    }
    bump(stored.variantId, stored.locationId, delta)
  }

  const moves = [...deltas.values()].filter((delta) => delta.quantity !== 0)
  if (moves.length > 0 && (facts.stockException || facts.heldByOrder)) {
    blockers.push({ code: "STOCK_NOT_RESERVED" })
  }
  const allocation = new Map<string, StockLine>()
  for (const item of [...facts.allocation, ...moves]) {
    const key = keyOf(item.variantId, item.locationId)
    const quantity = (allocation.get(key)?.quantity ?? 0) + item.quantity
    allocation.set(key, { variantId: item.variantId, locationId: item.locationId, quantity })
  }
  const after = [...allocation.values()]
  if (after.some((item) => item.quantity < 0)) {
    blockers.push({ code: "RESERVATION_INSUFFICIENT" })
  }
  if (blockers.length > 0) return { blockers, plan: null }
  return {
    blockers,
    plan: {
      addedLocations,
      reserve: moves.filter((move) => move.quantity > 0),
      release: moves
        .filter((move) => move.quantity < 0)
        .map((move) => ({ ...move, quantity: -move.quantity })),
      allocation: after.filter((item) => item.quantity > 0),
    },
  }
}

/** Throws the first shared refusal so apply keeps its single write-time error path. */
export function planAmendment(facts: AmendmentFacts, preview: AmendmentPreview): AmendmentPlan {
  const evaluation = evaluateAmendment(facts, preview)
  if (evaluation.plan) return evaluation.plan
  const [first] = evaluation.blockers
  return refuse(first ? amendmentRefusalMessage(first) : "unknown")
}
