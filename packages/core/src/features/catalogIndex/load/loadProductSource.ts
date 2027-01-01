import {
  channelStockLocations,
  channels,
  priceLists,
  prices,
  productChannels,
  productFacetValues,
  products,
  productTranslations,
  productVariants,
  stockLevels,
  stockLocations,
  variantChannels,
  variantFacetValues,
  variantOptionValues,
} from "@openmers/db"
import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm"
import { backorderRoomSql } from "../../../lib/setParts"
import { chunked, type Db, inChunks } from "../../../platform"
import { listFieldDefinitions } from "../../fieldDefinitions/queries"
import type { ProductSource, SourceChannel, SourcePrice } from "../build/types"
import { loadAssets, loadCollections, loadFacetValues, loadOptions } from "./loadExtras"
import { loadSets, withSets } from "./loadSets"

const group = <T, K extends string | number>(rows: T[], key: (r: T) => K) => {
  const out = new Map<K, T[]>()
  for (const r of rows) out.set(key(r), [...(out.get(key(r)) ?? []), r])
  return out
}

async function loadChannels(db: Db, productId: number): Promise<SourceChannel[]> {
  const rows = await db
    .select({
      id: channels.id,
      langs: channels.langs,
      defaultLang: channels.defaultLang,
      defaultCurrency: channels.defaultCurrency,
      listCurrency: priceLists.currency,
    })
    .from(productChannels)
    .innerJoin(channels, eq(channels.id, productChannels.channelId))
    .leftJoin(priceLists, eq(priceLists.id, channels.defaultPriceListId))
    .where(eq(productChannels.productId, productId))
  return rows.map((r) => ({
    id: r.id,
    langs: r.langs,
    defaultLang: r.defaultLang,
    currency: r.listCurrency ?? r.defaultCurrency,
  }))
}

/**
 * Tiers of each channel's default price list for the given variants, only while the list is live
 * (active, `starts_at <= now < ends_at`): the same rule the cart applies, so the index never shows a
 * price the cart answers `NO_PRICE` for.
 */
async function loadPrices(
  db: Db,
  channelIds: number[],
  variantIds: number[],
  now: number,
): Promise<SourcePrice[]> {
  if (channelIds.length === 0 || variantIds.length === 0) return []
  const out: SourcePrice[] = []
  // Both sides are bound lists; nested chunks keep the same rows as one query under D1's limit.
  for (const variantChunk of chunked(variantIds)) {
    for (const channelChunk of chunked(channelIds)) {
      out.push(
        ...(await db
          .select({
            channelId: channels.id,
            variantId: prices.variantId,
            minQty: prices.minQty,
            amount: prices.amount,
            compareAtAmount: prices.compareAtAmount,
          })
          .from(channels)
          .innerJoin(
            priceLists,
            and(
              eq(priceLists.id, channels.defaultPriceListId),
              eq(priceLists.status, "active"),
              or(isNull(priceLists.startsAt), lte(priceLists.startsAt, now)),
              or(isNull(priceLists.endsAt), gt(priceLists.endsAt, now)),
            ),
          )
          .innerJoin(prices, eq(prices.priceListId, priceLists.id))
          .where(and(inArray(channels.id, channelChunk), inArray(prices.variantId, variantChunk)))),
      )
    }
  }
  return out
}

async function loadAvailable(
  db: Db,
  channelIds: number[],
  variantIds: number[],
): Promise<Record<number, Record<number, number>>> {
  if (channelIds.length === 0 || variantIds.length === 0) return {}
  const out: Record<number, Record<number, number>> = {}
  // Both sides are bound lists; nested chunks keep the same rows as one query under D1's limit.
  for (const variantChunk of chunked(variantIds)) {
    for (const channelChunk of chunked(channelIds)) {
      const rows = await db
        .select({
          channelId: channelStockLocations.channelId,
          variantId: stockLevels.variantId,
          available: sql<number>`sum(${stockLevels.onHand} - ${stockLevels.reserved} - ${stockLevels.safety})
            + ${backorderRoomSql(sql`${stockLevels.variantId}`)}`,
        })
        .from(stockLevels)
        .innerJoin(
          channelStockLocations,
          eq(channelStockLocations.locationId, stockLevels.locationId),
        )
        .innerJoin(
          stockLocations,
          and(eq(stockLocations.id, stockLevels.locationId), eq(stockLocations.active, true)),
        )
        .where(
          and(
            inArray(stockLevels.variantId, variantChunk),
            inArray(channelStockLocations.channelId, channelChunk),
          ),
        )
        .groupBy(channelStockLocations.channelId, stockLevels.variantId)
      for (const r of rows) {
        const byVariant = out[r.channelId] ?? {}
        out[r.channelId] = byVariant
        byVariant[r.variantId] = Number(r.available)
      }
    }
  }
  return out
}

/**
 * Reads the write model of one product for the builders. `null` source when the product is deleted or not active:
 * the job then only removes its read-model rows. Several reads, not one round trip (job path).
 */
export async function loadProductSource(
  db: Db,
  productPublicId: string,
  now: number = Date.now(),
): Promise<{ id: number; source: ProductSource | null } | null> {
  const product = (
    await db.select().from(products).where(eq(products.publicId, productPublicId)).limit(1)
  )[0]
  if (!product) return null
  // draft and archived products have no read-model rows, so the shop never sees them
  if (product.deletedAt !== null || product.status !== "active")
    return { id: product.id, source: null }

  const variants = await db
    .select()
    .from(productVariants)
    .where(and(eq(productVariants.productId, product.id), isNull(productVariants.deletedAt)))
  const ids = variants.map((v) => v.id)

  const [translations, channelRows, vChannels, vOptions, vFacets, pFacets, fieldDefinitions] =
    await Promise.all([
      db.select().from(productTranslations).where(eq(productTranslations.productId, product.id)),
      loadChannels(db, product.id),
      inChunks(ids, (chunk) =>
        db.select().from(variantChannels).where(inArray(variantChannels.variantId, chunk)),
      ),
      inChunks(ids, (chunk) =>
        db.select().from(variantOptionValues).where(inArray(variantOptionValues.variantId, chunk)),
      ),
      inChunks(ids, (chunk) =>
        db.select().from(variantFacetValues).where(inArray(variantFacetValues.variantId, chunk)),
      ),
      db.select().from(productFacetValues).where(eq(productFacetValues.productId, product.id)),
      listFieldDefinitions(db, ["product", "variant"]),
    ])
  const bases = variants.flatMap((v) => (v.baseVariantId === null ? [] : [v.baseVariantId]))
  const channelIds = channelRows.map((c) => c.id)
  const facetIds = [...new Set([...pFacets, ...vFacets].map((f) => f.facetValueId))]
  const [options, facetValues, shown, collections, priceRows, available, sets] = await Promise.all([
    loadOptions(db, product.id),
    loadFacetValues(db, facetIds),
    loadAssets(db, product.id),
    loadCollections(db, ids),
    loadPrices(db, channelIds, ids, now),
    loadAvailable(db, channelIds, [...new Set([...ids, ...bases])]),
    loadSets(db, channelIds, product.id),
  ])

  const byVariant = {
    channels: group(vChannels, (r) => r.variantId),
    options: group(vOptions, (r) => r.variantId),
    facets: group(vFacets, (r) => r.variantId),
    collections: group(collections.memberships, (r) => r.variantId),
  }
  const source: ProductSource = {
    id: product.id,
    publicId: product.publicId,
    createdAt: product.createdAt,
    vendor: product.vendor,
    productType: product.productType,
    googleCategory: product.googleCategory,
    personalization: product.personalization ?? null,
    customFields: product.customFields,
    fieldDefinitions,
    translations: translations.map((t) => ({
      lang: t.lang,
      channelId: t.channelId,
      name: t.name,
      slug: t.slug,
      description: t.description,
      seoTitle: t.seoTitle,
      seoDescription: t.seoDescription,
    })),
    variants: variants.map((v) => ({
      id: v.id,
      publicId: v.publicId,
      sku: v.sku,
      barcode: v.barcode,
      leadTimeDays: v.leadTimeDays,
      unitMeasure: v.unitMeasure,
      customFields: v.customFields,
      trackInventory: v.trackInventory,
      minOrderQty: v.minOrderQty,
      orderMultiple: v.orderMultiple,
      baseVariantId: v.baseVariantId,
      unitFactor: v.unitFactor,
      contents: sets.contents.get(v.id) ?? [],
      channelIds: (byVariant.channels.get(v.id) ?? []).map((r) => r.channelId),
      optionValueIds: (byVariant.options.get(v.id) ?? []).map((r) => r.optionValueId),
      facetValueIds: (byVariant.facets.get(v.id) ?? []).map((r) => r.facetValueId),
      collectionIds: (byVariant.collections.get(v.id) ?? []).map((r) => r.collectionId),
    })),
    productFacetValueIds: pFacets.map((f) => f.facetValueId),
    facetValues,
    options,
    ...shown,
    channels: channelRows,
    prices: priceRows,
    available: withSets(available, sets.sellable),
    collectionChannels: collections.channels,
    collectionPublicIds: collections.publicIds,
  }
  return { id: product.id, source }
}
