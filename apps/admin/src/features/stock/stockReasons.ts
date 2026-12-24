import { m } from "../../paraglide/messages.js"
/** Reasons a person picks for a stock change, as the API names them. */
export const reasonLabels = {
  correction: m.correction(),
  count: m.count(),
  received: m.received(),
  returned: m.returned(),
  damaged: m.damaged(),
  lost: m.theft_or_loss(),
  giveaway: m.gift_or_promotion(),
  other: m.other(),
} as const

export type StockReason = keyof typeof reasonLabels

export const reasonOptions = Object.entries(reasonLabels).map(([value, label]) => ({
  value: value as StockReason,
  label,
}))

const kindLabels: Record<string, string> = {
  adjustment: m.adjusted(),
  reservation: m.order_placed(),
  release: m.reservation_released(),
  sale: m.shipped(),
  return: m.returned(),
  transfer: m.moved_between_locations(),
  erp_sync: m.synced(),
}

/** What happened: the reason when a person gave one, otherwise the kind of movement. */
export function activityLabel(row: { kind: string; reason: string | null }): string {
  if (row.kind === "adjustment" && row.reason && row.reason in reasonLabels) {
    return reasonLabels[row.reason as StockReason]
  }
  return kindLabels[row.kind] ?? row.kind
}
