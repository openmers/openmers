export type SessionPriceListRow = { id: number; publicId: string; channelId: number; type: string }

/**
 * Price lists a session may use (`public_id`): the customer's own lists first (company list before
 * group lists, see `selectPriceLists`) then the channel's non-contract lists. Contract lists never
 * leak to guests or to other companies.
 */
export function orderSessionPriceLists(
  lists: readonly SessionPriceListRow[],
  channelId: number,
  customerListIds: readonly number[],
): string[] {
  const byId = new Map(lists.map((list) => [list.id, list]))
  const ordered: SessionPriceListRow[] = []
  const seen = new Set<number>()
  for (const id of customerListIds) {
    const list = byId.get(id)
    if (list && !seen.has(list.id)) {
      ordered.push(list)
      seen.add(list.id)
    }
  }
  for (const list of lists) {
    if (seen.has(list.id)) continue
    if (list.channelId === channelId && list.type !== "contract") {
      ordered.push(list)
      seen.add(list.id)
    }
  }
  return ordered.map((list) => list.publicId)
}
