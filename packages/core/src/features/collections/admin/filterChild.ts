import type { CollectionFilterOp } from "./resolveFilters"
import { ruleOf } from "./rules"

/**
 * Facet value ids that turn the parent collection into this child, or `null`: only a child that takes
 * over its parent's products, asks for all its values and nothing else is such a page of a filter.
 */
export function filterValuesOf(child: {
  inheritFilters: boolean
  filters: readonly CollectionFilterOp[] | null
}): number[] | null {
  const rule = ruleOf(child.filters)
  if (!rule || !child.inheritFilters || rule.conditions.length > 0) return null
  const ids = rule.facetValueIds
  return ids.length === 0 || (rule.match === "any" && ids.length > 1) ? null : ids
}
