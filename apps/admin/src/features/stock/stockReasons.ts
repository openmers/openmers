/** Reasons a person picks for a stock change, as the API names them. */
export const reasonLabels = {
  correction: "Correction",
  count: "Count",
  received: "Received",
  returned: "Returned",
  damaged: "Damaged",
  lost: "Theft or loss",
  giveaway: "Gift or promotion",
  other: "Other",
} as const

export type StockReason = keyof typeof reasonLabels

export const reasonOptions = Object.entries(reasonLabels).map(([value, label]) => ({
  value: value as StockReason,
  label,
}))

const kindLabels: Record<string, string> = {
  adjustment: "Adjusted",
  reservation: "Order placed",
  release: "Reservation released",
  sale: "Shipped",
  return: "Returned",
  transfer: "Moved between locations",
  erp_sync: "Synced",
}

/** What happened: the reason when a person gave one, otherwise the kind of movement. */
export function activityLabel(row: { kind: string; reason: string | null }): string {
  if (row.kind === "adjustment" && row.reason && row.reason in reasonLabels) {
    return reasonLabels[row.reason as StockReason]
  }
  return kindLabels[row.kind] ?? row.kind
}
