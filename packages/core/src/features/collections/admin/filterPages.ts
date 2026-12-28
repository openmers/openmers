import {
  collections,
  collectionTranslations,
  facets,
  facetTranslations,
  facetValues,
  facetValueTranslations,
} from "@openmers/db"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import { inChunks } from "../../../platform"
import { filterValuesOf } from "./filterChild"
import { depthOf, MAX_DEPTH } from "./tree"
import type { CollectionAdminCtx } from "./types"

export type FilterPage = {
  facetCode: string
  facetName: string
  code: string
  /** Language → name of the value. */
  names: Record<string, string>
  /** Products a shopper sees with this filter in this collection. */
  productCount: number
  /** The collection below this one that stands for the filter. */
  page: { publicId: string; name: string } | null
}
export type FilterPages = {
  /** Collections nest three levels deep; the lowest takes no more. */
  canAdd: boolean
  items: FilterPage[]
}

/** The most useful filters come first; a shop needs no page for the rest. */
const MAX_ITEMS = 200

/** Every filter value of the products a collection shows, with the page it has. `null` = no such one. */
export async function listFilterPages(
  ctx: Pick<CollectionAdminCtx, "platform" | "channel" | "lang">,
  publicId: string,
): Promise<FilterPages | null> {
  const { db } = ctx.platform
  const [parent] = await db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.publicId, publicId), isNull(collections.deletedAt)))
    .limit(1)
  if (!parent) return null
  const [counts, children, depth] = await Promise.all([
    db.all<{
      id: number
      n: number
    }>(sql`SELECT f.facet_value_id AS id, count(DISTINCT ci.product_id) AS n
      FROM catalog_index_collections m
      JOIN catalog_index_facets f ON f.channel_id = m.channel_id AND f.variant_id = m.variant_id
      JOIN catalog_index ci ON ci.channel_id = m.channel_id AND ci.lang = ${ctx.channel.defaultLang}
        AND ci.variant_id = m.variant_id
      WHERE m.channel_id = ${ctx.channel.id} AND m.collection_id = ${parent.id}
      GROUP BY f.facet_value_id ORDER BY n DESC, id LIMIT ${MAX_ITEMS}`),
    db
      .select({
        id: collections.id,
        publicId: collections.publicId,
        inheritFilters: collections.inheritFilters,
        filters: collections.filters,
      })
      .from(collections)
      .where(and(eq(collections.parentId, parent.id), isNull(collections.deletedAt))),
    depthOf(db, parent.id),
  ])
  const pageOf = new Map<number, (typeof children)[number]>()
  for (const child of children) {
    const ids = filterValuesOf(child)
    if (ids?.length === 1 && ids[0] !== undefined) pageOf.set(ids[0], child)
  }
  const ids = counts.map((row) => row.id)
  const [values, valueNames, facetNames, childNames] = await Promise.all([
    inChunks(ids, (chunk) =>
      db
        .select({
          id: facetValues.id,
          code: facetValues.code,
          facet: facets.code,
          facetId: facets.id,
        })
        .from(facetValues)
        .innerJoin(facets, eq(facets.id, facetValues.facetId))
        .where(and(inArray(facetValues.id, chunk), eq(facets.private, false))),
    ),
    inChunks(ids, (chunk) =>
      db
        .select({
          id: facetValueTranslations.facetValueId,
          lang: facetValueTranslations.lang,
          name: facetValueTranslations.name,
        })
        .from(facetValueTranslations)
        .where(inArray(facetValueTranslations.facetValueId, chunk)),
    ),
    db
      .select({
        id: facetTranslations.facetId,
        lang: facetTranslations.lang,
        name: facetTranslations.name,
      })
      .from(facetTranslations),
    inChunks(
      [...pageOf.values()].map((child) => child.id),
      (chunk) =>
        db
          .select({
            id: collectionTranslations.collectionId,
            lang: collectionTranslations.lang,
            name: collectionTranslations.name,
          })
          .from(collectionTranslations)
          .where(inArray(collectionTranslations.collectionId, chunk)),
    ),
  ])
  const shown = (rows: readonly { id: number; lang: string; name: string }[], id: number) => {
    const own = rows.filter((row) => row.id === id)
    return (own.find((row) => row.lang === ctx.lang) ?? own[0])?.name
  }
  const byId = new Map(values.map((value) => [value.id, value]))
  const items = counts.flatMap(({ id, n }): FilterPage[] => {
    const value = byId.get(id)
    if (!value) return []
    const child = pageOf.get(id)
    return [
      {
        facetCode: value.facet,
        facetName: shown(facetNames, value.facetId) ?? value.facet,
        code: value.code,
        names: Object.fromEntries(
          valueNames.filter((row) => row.id === id).map((row) => [row.lang, row.name]),
        ),
        productCount: Number(n),
        page: child
          ? { publicId: child.publicId, name: shown(childNames, child.id) ?? child.publicId }
          : null,
      },
    ]
  })
  return { canAdd: depth < MAX_DEPTH, items }
}
