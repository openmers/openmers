import { productVariants, stockLevels, stockMovements } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { type AtomicStatement, affected, guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { variantIdByPublicId } from "../../catalog/products/statements"
import { auditActorOf } from "../../catalog/products/types"
import type { BucketThresholds } from "../bucket/stockBucket"
import { locationLowStockStatements } from "../notify/lowStock"
import { loadLowStockThreshold } from "../settings"
import { type StockCtx, StockError } from "../types"
import { originColumns, type StockOrigin } from "./origin"
import {
  classifyLevelMiss,
  ensureLevelStatement,
  levelGuard,
  loadStockBundles,
  locationIdByPublicId,
  stockReindexStatements,
} from "./statements"

export type AdjustStockInput = StockOrigin & {
  variantPublicId: string
  locationPublicId: string
  /** Signed `on_hand` delta (count correction); cannot be 0. */
  delta: number
  thresholds?: BucketThresholds
}

/**
 * Manual adjustment (04-stok `adjustment`): level + `stock_movements` + audit (+ `reindex` if the bucket
 * changed) in the **same** `atomic()`. If the row is missing it is opened at zero. If the resulting `on_hand` is negative no
 * row is written (`INVALID_INPUT`); a decrease below `reserved` is refused the same way (`CONFLICT`). Conditional rows come before the update and are bound to the same
 * condition as the update; no write can interleave within the same transaction, so both hold or neither does.
 */
export async function adjustStock(
  ctx: StockCtx,
  input: AdjustStockInput,
): Promise<{ applied: true }> {
  const { delta } = input
  if (!Number.isSafeInteger(delta) || delta === 0) {
    throw new StockError("INVALID_INPUT", "delta must be a non-zero integer")
  }
  const p = ctx.platform
  const variantId = variantIdByPublicId(input.variantPublicId)
  const locationId = locationIdByPublicId(input.locationPublicId)
  // A decrease may not drop on_hand below what is reserved (shipping would then fail).
  const keepsReserved = (row: string) =>
    delta > 0 ? sql`` : sql` AND ${sql.raw(row)}"on_hand" + ${delta} >= ${sql.raw(row)}"reserved"`
  const fits = levelGuard(
    variantId,
    locationId,
    sql`s."on_hand" + ${delta} >= 0${keepsReserved("s.")}`,
  )
  const thresholds = input.thresholds ?? { low: await loadLowStockThreshold(p.db, ctx.channel.id) }
  const [variant] = await p.db
    .select({ id: productVariants.id })
    .from(productVariants)
    .where(eq(productVariants.publicId, input.variantPublicId))
    .limit(1)
  const lowStock =
    variant === undefined
      ? []
      : await locationLowStockStatements(
          { db: p.db },
          { channelId: ctx.channel.id, threshold: thresholds.low, now: ctx.now },
          input.locationPublicId,
          { variantId: variant.id, delta, locationId },
          fits,
        )

  const stmts: AtomicStatement[] = [
    ensureLevelStatement(input.variantPublicId, input.locationPublicId, ctx.now),
    guardedInsertStatement(
      stockMovements,
      {
        variantId,
        locationId,
        kind: "adjustment",
        quantity: delta,
        units: delta,
        refType: "manual",
        ...originColumns(ctx, input),
        createdAt: ctx.now,
      },
      fits,
    ),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "stock:write",
        entityType: "stock_level",
        entityPublicId: input.variantPublicId,
        channelId: ctx.channel.id,
        after: {
          variant: input.variantPublicId,
          location: input.locationPublicId,
          delta,
          reason: input.reason,
        },
        requestId: ctx.requestId,
      },
      ctx.now,
      fits,
    ),
    ...(variant === undefined
      ? []
      : stockReindexStatements(variant.id, delta, await loadStockBundles(p, variant.id), {
          thresholds,
          channelId: ctx.channel.id,
          locationId,
          now: ctx.now,
          guard: fits,
          requestId: ctx.requestId,
        })),
    ...lowStock,
    p.db
      .update(stockLevels)
      .set({
        onHand: sql`${stockLevels.onHand} + ${delta}`,
        version: sql`${stockLevels.version} + 1`,
        updatedAt: ctx.now,
      })
      .where(
        sql`${stockLevels.variantId} = ${variantId} AND ${stockLevels.locationId} = ${locationId}
          AND ${stockLevels.onHand} + ${delta} >= 0${keepsReserved("")}`,
      )
      .toSQL(),
  ]

  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) {
    await classifyLevelMiss(p.db, input.variantPublicId, input.locationPublicId)
    const [row] = await p.db
      .select({ onHand: stockLevels.onHand })
      .from(stockLevels)
      .where(
        sql`${stockLevels.variantId} = ${variantId} AND ${stockLevels.locationId} = ${locationId}`,
      )
      .limit(1)
    if (row !== undefined && row.onHand + delta >= 0) {
      throw new StockError("CONFLICT", "on hand cannot go below reserved")
    }
    throw new StockError("INVALID_INPUT", "on-hand stock cannot go negative")
  }
  return { applied: true }
}
