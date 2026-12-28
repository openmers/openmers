import {
  catalogIndex,
  collections,
  collectionTranslations,
  pageTranslations,
  postTranslations,
} from "@openmers/db"
import { and, asc, inArray, type SQL, sql } from "drizzle-orm"
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"
import type { Db } from "../../../platform"

export type SitemapAlternate = { lang: string; slug: string }

/** Noindex/none robots rows stay out; NULL robots remain included. */
export function indexable(column: SQLiteColumn): SQL {
  return sql`(${column} IS NULL OR (lower(${column}) NOT LIKE '%noindex%' AND lower(${column}) NOT LIKE '%none%'))`
}

/** A collection search engines may have: not kept from them, and with something to show. */
export const indexableCollection = (channelId: number) => sql`${indexable(collections.robots)}
  AND EXISTS (SELECT 1 FROM catalog_index_collections m
    WHERE m.channel_id = ${channelId} AND m.collection_id = ${collections.id})`

/** A product shown in borrowed text (no translation in this language) is not offered to search engines. */
export const translated = sql`EXISTS (SELECT 1 FROM product_translations pt
  WHERE pt.product_id = ${catalogIndex.productId} AND pt.lang = ${catalogIndex.lang}
    AND (pt.channel_id IS NULL OR pt.channel_id = ${catalogIndex.channelId}))`

type TranslationCols = {
  table: SQLiteTable
  id: SQLiteColumn
  lang: SQLiteColumn
  slug: SQLiteColumn
}

/** Language versions per record id, restricted to the channel languages. */
export async function alternatesOf(
  db: Db,
  cols: TranslationCols,
  ids: readonly number[],
  langs: readonly string[],
): Promise<Map<number, SitemapAlternate[]>> {
  if (ids.length === 0) return new Map()
  const rows = (await db
    .select({ id: cols.id, lang: cols.lang, slug: cols.slug })
    .from(cols.table)
    .where(and(inArray(cols.id, [...ids]), inArray(cols.lang, [...langs])))
    .orderBy(asc(cols.lang))) as { id: number; lang: string; slug: string }[]
  return groupAlternates(rows)
}

export function groupAlternates(
  rows: readonly (SitemapAlternate & { id: number })[],
): Map<number, SitemapAlternate[]> {
  const out = new Map<number, SitemapAlternate[]>()
  for (const row of rows) {
    const list = out.get(row.id) ?? []
    list.push({ lang: row.lang, slug: row.slug })
    out.set(row.id, list)
  }
  return out
}

export const COLLECTION_COLS: TranslationCols = {
  table: collectionTranslations,
  id: collectionTranslations.collectionId,
  lang: collectionTranslations.lang,
  slug: collectionTranslations.slug,
}
export const PAGE_COLS: TranslationCols = {
  table: pageTranslations,
  id: pageTranslations.pageId,
  lang: pageTranslations.lang,
  slug: pageTranslations.slug,
}
export const POST_COLS: TranslationCols = {
  table: postTranslations,
  id: postTranslations.postId,
  lang: postTranslations.lang,
  slug: postTranslations.slug,
}
