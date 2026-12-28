import { facets, facetValues } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import { type Db, inChunks } from "../../../platform"
import { type CollectionFilterOp, ruleOf } from "../../collections"

type Child = {
  id: number
  inheritFilters: boolean
  robots: string | null
  filters: readonly CollectionFilterOp[] | null
}

/**
 * The facet values (`facet:value`) that turn the parent collection into each of its children, by
 * child id. Only a child that is exactly that has any: it takes over its parent's products, asks for
 * all its values, nothing else, and may be found by search engines.
 */
export async function childFacets(
  db: Db,
  children: readonly Child[],
): Promise<Map<number, string[]>> {
  const wanted = new Map<number, number[]>()
  for (const child of children) {
    const rule = ruleOf(child.filters)
    if (!rule || !child.inheritFilters || /noindex|none/i.test(child.robots ?? "")) continue
    const ids = rule.facetValueIds
    if (ids.length === 0 || rule.conditions.length > 0) continue
    if (rule.match === "any" && ids.length > 1) continue
    wanted.set(child.id, ids)
  }
  const rows = await inChunks([...new Set([...wanted.values()].flat())], (ids) =>
    db
      .select({ id: facetValues.id, facet: facets.code, value: facetValues.code })
      .from(facetValues)
      .innerJoin(facets, eq(facets.id, facetValues.facetId))
      .where(and(inArray(facetValues.id, ids), eq(facets.private, false))),
  )
  const refs = new Map(rows.map((row) => [row.id, `${row.facet}:${row.value}`]))
  const out = new Map<number, string[]>()
  for (const [child, values] of wanted) {
    const own = values.flatMap((id) => refs.get(id) ?? [])
    if (own.length === values.length) out.set(child, own)
  }
  return out
}
