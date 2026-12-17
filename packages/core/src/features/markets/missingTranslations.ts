import {
  collectionChannels,
  collections,
  collectionTranslations,
  markets,
  pageChannels,
  pages,
  pageTranslations,
  productChannels,
  products,
  productTranslations,
} from "@openmers/db"
import { and, asc, eq, inArray, isNull, notExists, or, type SQL, sql } from "drizzle-orm"
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"
import { MarketError, type MarketsCtx } from "./types"

export type MissingTranslationItem = { publicId: string; name: string }
export type MissingTranslationGroup = { count: number; items: MissingTranslationItem[] }
export type MissingTranslationsReport = {
  marketId: string
  lang: string
  products: MissingTranslationGroup
  collections: MissingTranslationGroup
  pages: MissingTranslationGroup
}

type TranslationRow = { entityId: number; lang: string; name: string }

const FIRST = 20

function chooseName(
  rows: TranslationRow[],
  entityId: number,
  lang: string,
  defaultLang: string,
): string {
  const own = rows.filter((row) => row.entityId === entityId)
  const chosen =
    own.find((row) => row.lang === lang) ?? own.find((row) => row.lang === defaultLang) ?? own[0]
  return chosen?.name ?? ""
}

function channelActive(
  tableId: AnySQLiteColumn,
  linkTable: typeof productChannels | typeof collectionChannels | typeof pageChannels,
  linkEntity:
    | typeof productChannels.productId
    | typeof collectionChannels.collectionId
    | typeof pageChannels.pageId,
  channelId: number,
): SQL {
  return or(
    sql`EXISTS (SELECT 1 FROM ${linkTable} WHERE ${linkEntity} = ${tableId} AND ${linkTable.channelId} = ${channelId})`,
    sql`NOT EXISTS (SELECT 1 FROM ${linkTable} WHERE ${linkEntity} = ${tableId})`,
  ) as SQL
}

export async function missingTranslations(
  ctx: MarketsCtx,
  marketPublicId: string,
): Promise<MissingTranslationsReport> {
  const db = ctx.platform.db
  const market = (
    await db
      .select({ publicId: markets.publicId, lang: markets.lang })
      .from(markets)
      .where(and(eq(markets.channelId, ctx.channel.id), eq(markets.publicId, marketPublicId)))
      .limit(1)
  )[0]
  if (!market) throw new MarketError("MARKET_NOT_FOUND", "market not found")

  const lang = market.lang
  const fallback = ctx.channel.defaultLang
  const channelId = ctx.channel.id

  const productMissing = notExists(
    db
      .select({ one: productTranslations.id })
      .from(productTranslations)
      .where(
        and(
          eq(productTranslations.productId, products.id),
          eq(productTranslations.lang, lang),
          or(isNull(productTranslations.channelId), eq(productTranslations.channelId, channelId)),
        ),
      ),
  )
  const productWhere = and(
    isNull(products.deletedAt),
    channelActive(products.id, productChannels, productChannels.productId, channelId),
    productMissing,
  )
  const [productCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(products)
    .where(productWhere)
  const productRows = await db
    .select({ id: products.id, publicId: products.publicId })
    .from(products)
    .where(productWhere)
    .orderBy(asc(products.publicId))
    .limit(FIRST)

  const collectionMissing = notExists(
    db
      .select({ one: collectionTranslations.collectionId })
      .from(collectionTranslations)
      .where(
        and(
          eq(collectionTranslations.collectionId, collections.id),
          eq(collectionTranslations.lang, lang),
        ),
      ),
  )
  const collectionWhere = and(
    isNull(collections.deletedAt),
    channelActive(collections.id, collectionChannels, collectionChannels.collectionId, channelId),
    collectionMissing,
  )
  const [collectionCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(collections)
    .where(collectionWhere)
  const collectionRows = await db
    .select({ id: collections.id, publicId: collections.publicId })
    .from(collections)
    .where(collectionWhere)
    .orderBy(asc(collections.publicId))
    .limit(FIRST)

  const pageMissing = notExists(
    db
      .select({ one: pageTranslations.pageId })
      .from(pageTranslations)
      .where(and(eq(pageTranslations.pageId, pages.id), eq(pageTranslations.lang, lang))),
  )
  const pageWhere = and(
    isNull(pages.deletedAt),
    channelActive(pages.id, pageChannels, pageChannels.pageId, channelId),
    pageMissing,
  )
  const [pageCount] = await db.select({ count: sql<number>`count(*)` }).from(pages).where(pageWhere)
  const pageRows = await db
    .select({ id: pages.id, publicId: pages.publicId })
    .from(pages)
    .where(pageWhere)
    .orderBy(asc(pages.publicId))
    .limit(FIRST)

  const productIds = productRows.map((row) => row.id)
  const collectionIds = collectionRows.map((row) => row.id)
  const pageIds = pageRows.map((row) => row.id)

  const [productTranslationsRows, collectionTranslationRows, pageTranslationRows] =
    await Promise.all([
      productIds.length === 0
        ? []
        : db
            .select({
              entityId: productTranslations.productId,
              lang: productTranslations.lang,
              name: productTranslations.name,
            })
            .from(productTranslations)
            .where(
              and(
                inArray(productTranslations.productId, productIds),
                or(
                  isNull(productTranslations.channelId),
                  eq(productTranslations.channelId, channelId),
                ),
              ),
            )
            .orderBy(asc(productTranslations.lang)),
      collectionIds.length === 0
        ? []
        : db
            .select({
              entityId: collectionTranslations.collectionId,
              lang: collectionTranslations.lang,
              name: collectionTranslations.name,
            })
            .from(collectionTranslations)
            .where(inArray(collectionTranslations.collectionId, collectionIds))
            .orderBy(asc(collectionTranslations.lang)),
      pageIds.length === 0
        ? []
        : db
            .select({
              entityId: pageTranslations.pageId,
              lang: pageTranslations.lang,
              name: pageTranslations.title,
            })
            .from(pageTranslations)
            .where(inArray(pageTranslations.pageId, pageIds))
            .orderBy(asc(pageTranslations.lang)),
    ])

  return {
    marketId: market.publicId,
    lang,
    products: {
      count: Number(productCount?.count ?? 0),
      items: productRows.map((row) => ({
        publicId: row.publicId,
        name: chooseName(productTranslationsRows, row.id, lang, fallback),
      })),
    },
    collections: {
      count: Number(collectionCount?.count ?? 0),
      items: collectionRows.map((row) => ({
        publicId: row.publicId,
        name: chooseName(collectionTranslationRows, row.id, lang, fallback),
      })),
    },
    pages: {
      count: Number(pageCount?.count ?? 0),
      items: pageRows.map((row) => ({
        publicId: row.publicId,
        name: chooseName(pageTranslationRows, row.id, lang, fallback),
      })),
    },
  }
}
