import { productVariants, stockLevels, stockLocations } from "@openmers/db"
import { and, eq, isNull, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, guardedInsertStatement } from "../../../platform"
import { reindexForVariantStatement } from "../../catalog/products/reindexForVariant"
import { variantIdByPublicId } from "../../catalog/products/statements"
import type { BucketThresholds } from "../bucket/stockBucket"
import { lowStockThresholdSql } from "../notify/lowStock"
import { StockError } from "../types"
import { channelAvailableSql } from "./channelAvailable"

export function locationIdByPublicId(publicId: string): SQL {
  return sql`(SELECT ${stockLocations.id} FROM ${stockLocations} WHERE ${stockLocations.publicId} = ${publicId})`
}

/** A variant that can carry a stock row: not deleted and not a bundle (04-stok §8: bundles have no row). */
function stockVariantGuard(variantPublicId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM ${productVariants}
    WHERE ${productVariants.publicId} = ${variantPublicId}
      AND ${productVariants.deletedAt} IS NULL
      AND ${productVariants.baseVariantId} IS NULL)`
}

/** Opens the level row at zero if missing (when the variant and warehouse are valid); leaves it alone otherwise. */
export function ensureLevelStatement(
  variantPublicId: string,
  locationPublicId: string,
  now: number,
): AtomicStatement {
  const stmt = guardedInsertStatement(
    stockLevels,
    {
      variantId: variantIdByPublicId(variantPublicId),
      locationId: locationIdByPublicId(locationPublicId),
      createdAt: now,
      updatedAt: now,
    },
    sql`${stockVariantGuard(variantPublicId)} AND EXISTS (SELECT 1 FROM ${stockLocations}
      WHERE ${stockLocations.publicId} = ${locationPublicId})`,
  )
  return { ...stmt, sql: `${stmt.sql} on conflict do nothing` }
}

/** Condition on the level row (alias `s`); `cond` is the row condition (e.g. `s.on_hand + ? >= 0`). */
export function levelGuard(variantId: SQL, locationId: SQL, cond: SQL): SQL {
  return sql`EXISTS (SELECT 1 FROM "stock_levels" s
    WHERE s."variant_id" = ${variantId} AND s."location_id" = ${locationId} AND ${cond})`
}

export function bucketSql(available: SQL, low: number | SQL): SQL {
  return sql`(CASE WHEN ${available} <= 0 THEN 'out'
    WHEN ${available} <= ${low} THEN 'low' ELSE 'in_stock' END)`
}

/**
 * The same rule as `stockBucket`, in SQL: true if, for any channel selling from warehouse
 * `locationId` (linked and active), the bucket of its sellable read **before** the write differs
 * from the bucket after `+ delta`. The reindex job rebuilds every channel of the product, so one
 * row covers them all. `t` is the writing channel's threshold; others use their stored setting.
 * The `reindex` statement comes before the update.
 */
export function bucketChangeGuard(
  variantId: SQL,
  delta: SQL,
  t: BucketThresholds,
  scope: StockScope,
  unitFactor = 1,
): SQL {
  const channel = sql`w."channel_id"`
  const before = channelAvailableSql(variantId, channel)
  const after = sql`(${before} + (${delta}))`
  const low = sql`(CASE WHEN ${channel} = ${scope.channelId} THEN ${t.low}
    ELSE ${lowStockThresholdSql(channel)} END)`
  // a bundle sells `floor(base / unit_factor)` as in `variantBucket` (a bound number may be REAL)
  const per = (n: SQL) => (unitFactor === 1 ? n : sql`CAST(${n} / ${unitFactor} AS INTEGER)`)
  return sql`EXISTS (SELECT 1 FROM "channel_stock_locations" w
    JOIN "stock_locations" wl ON wl."id" = w."location_id" AND wl."active" = 1
    WHERE w."location_id" = ${scope.locationId}
      AND ${bucketSql(per(before), low)} <> ${bucketSql(per(after), low)})`
}

/** The writing channel (its threshold may be given explicitly) and the warehouse it writes. */
export type StockScope = { channelId: number; locationId: number | SQL }

export type StockBundle = { id: number; baseVariantId: number; unitFactor: number }

/** Live bundles built on one stock variant, for `stockReindexStatements`. */
export function loadStockBundles(db: Db, variantId: number): Promise<StockBundle[]> {
  return db
    .select({
      id: productVariants.id,
      baseVariantId: sql<number>`${variantId}`,
      unitFactor: productVariants.unitFactor,
    })
    .from(productVariants)
    .where(and(eq(productVariants.baseVariantId, variantId), isNull(productVariants.deletedAt)))
}

/**
 * `reindex` jobs for `delta` units on stock variant `variantId`: its own product and every bundle
 * built on it, each only when its bucket changes and `guard` holds. Put them before the level update.
 */
export function stockReindexStatements(
  variantId: number,
  delta: number | SQL,
  bundles: readonly StockBundle[],
  input: StockScope & { thresholds: BucketThresholds; now: number; guard: SQL; requestId?: string },
): AtomicStatement[] {
  const base = sql`${variantId}`
  const reindex = (target: number, unitFactor: number) =>
    reindexForVariantStatement(
      sql`${target}`,
      input.now,
      sql`${input.guard} AND ${bucketChangeGuard(base, sql`${delta}`, input.thresholds, input, unitFactor)}`,
      input.requestId,
    )
  return [
    reindex(variantId, 1),
    ...bundles.filter((b) => b.baseVariantId === variantId).map((b) => reindex(b.id, b.unitFactor)),
  ]
}

/** 0 rows: `NOT_FOUND` if the variant/warehouse is missing, `INVALID_INPUT` for a bundle variant; returns otherwise. */
export async function classifyLevelMiss(
  db: Db,
  variantPublicId: string,
  locationPublicId: string,
): Promise<void> {
  const variant = (
    await db
      .select({ deletedAt: productVariants.deletedAt, base: productVariants.baseVariantId })
      .from(productVariants)
      .where(eq(productVariants.publicId, variantPublicId))
      .limit(1)
  )[0]
  if (!variant || variant.deletedAt !== null) throw new StockError("NOT_FOUND", "variant not found")
  if (variant.base !== null) {
    throw new StockError(
      "INVALID_INPUT",
      "stock cannot be written to a bundle variant (write to the base variant)",
    )
  }
  const location = await db
    .select({ id: stockLocations.id })
    .from(stockLocations)
    .where(eq(stockLocations.publicId, locationPublicId))
    .limit(1)
  if (location.length === 0) throw new StockError("NOT_FOUND", "location not found")
}
