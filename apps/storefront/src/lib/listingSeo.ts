import { type CatalogFilters, filteredRobots, withCatalogFilters } from "./catalogFilters"
import type { CollectionModel } from "./presentContent"

export type ListingSeo = {
  /** Address search engines should keep for what the page shows. */
  canonicalPath: string
  robots: string | null
  /** An address that leads nowhere: a filter or a page of the list without a single product. */
  missing: boolean
}

/**
 * What search engines hear about a product list. The plain list and each further page of it stand for
 * themselves. A filter stays out of the index, except one that has its own collection below this one:
 * it points there, so that page collects what the filter earns.
 */
export function listingSeo(input: {
  collection: Pick<CollectionModel, "robots" | "children">
  basePath: string
  filters: CatalogFilters
  cursor: string | undefined
  found: number
}): ListingSeo {
  const { collection, basePath, filters, cursor, found } = input
  const { facets, sort } = filters
  const missing = found === 0 && (facets.length > 0 || cursor !== undefined)
  const same = (other: readonly string[] = []) =>
    other.length === facets.length && facets.every((facet) => other.includes(facet))
  const own =
    facets.length > 0 && !sort && !cursor && !missing
      ? collection.children.find((child) => same(child.facets))
      : undefined
  if (own) return { canonicalPath: own.href, robots: collection.robots, missing }
  if (facets.length > 0 || sort) {
    const robots = filteredRobots(collection.robots, filters)
    return { canonicalPath: basePath, robots, missing }
  }
  return {
    canonicalPath: cursor ? withCatalogFilters(basePath, filters, cursor) : basePath,
    robots: found === 0 ? "noindex,follow" : collection.robots,
    missing,
  }
}
