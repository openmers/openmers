/**
 * Customer-specific price list ids in tie-break order. The company list comes before the
 * customer-group lists (company list wins ties against group lists with equal priority): when the
 * company has a list it comes first and the group lists stay as fallback. Duplicate ids are kept
 * once in their first position.
 */
export function selectPriceLists(input: {
  companyPriceListId?: number | null
  groupPriceListIds?: readonly number[]
}): number[] {
  const ids: number[] = []
  if (input.companyPriceListId !== null && input.companyPriceListId !== undefined) {
    ids.push(input.companyPriceListId)
  }
  for (const id of input.groupPriceListIds ?? []) {
    if (!ids.includes(id)) ids.push(id)
  }
  return ids
}
