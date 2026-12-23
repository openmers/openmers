import { productVariants, stockLevels, stockMovements } from "@openmers/db"
import { eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, affected, guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { variantIdByPublicId } from "../../catalog/products/statements"
import { auditActorOf } from "../../catalog/products/types"
import type { BucketThresholds } from "../bucket/stockBucket"
import { locationLowStockStatements } from "../notify/lowStock"
import { loadLowStockThreshold } from "../settings"
import { assertCount, type StockCtx, StockError } from "../types"
import { originColumns, type StockOrigin } from "./origin"
import {
  classifyLevelMiss,
  ensureLevelStatement,
  levelGuard,
  loadStockBundles,
  locationIdByPublicId,
  stockReindexStatements,
} from "./statements"

export type SetStockInput = StockOrigin & {
  variantPublicId: string
  locationPublicId: string
  /** Absolute on-hand quantity (count / ERP); `reserved` is left untouched (04-stok §4). */
  onHand?: number
  /** Units held back from sale: a safety buffer, damaged goods and goods under quality control. */
  safety?: number
  damaged?: number
  quality?: number
  /** Shelf or bin name in this warehouse; `null` clears it. */
  bin?: string | null
  /** A count: refused with `CONFLICT` when the on-hand quantity is no longer the one counted against. */
  expectedOnHand?: number
  refType?: "manual" | "import"
  /** If given, the write is conditional on this version (`version` protected); `CONFLICT` on mismatch. */
  version?: number
  thresholds?: BucketThresholds
}

/**
 * Absolute stock write: level + movement (`units` = new − old, read before the update) +
 * audit (+ `reindex` if the bucket changed) in one `atomic()`. If the row is missing it is opened at zero.
 */
export async function setStock(
  ctx: StockCtx,
  input: SetStockInput,
): Promise<{ version: number | null }> {
  const { onHand, safety, damaged, quality, version, expectedOnHand } = input
  const counts = {
    "on-hand quantity": onHand,
    "safety stock": safety,
    "damaged quantity": damaged,
    "quality control quantity": quality,
    version,
    "expected quantity": expectedOnHand,
  }
  for (const [what, value] of Object.entries(counts)) {
    if (value !== undefined) assertCount(value, what)
  }
  const p = ctx.platform
  const variantId = variantIdByPublicId(input.variantPublicId)
  const locationId = locationIdByPublicId(input.locationPublicId)
  const versionOk = version === undefined ? sql`1 = 1` : sql`s."version" = ${version}`
  const countOk = expectedOnHand === undefined ? sql`1 = 1` : sql`s."on_hand" = ${expectedOnHand}`
  // The new on_hand may not drop below what is reserved (shipping would then fail); raising is fine.
  const keepsReserved =
    onHand === undefined ? sql`1 = 1` : sql`(${onHand} >= s."reserved" OR ${onHand} >= s."on_hand")`
  const fits = levelGuard(
    variantId,
    locationId,
    sql`${versionOk} AND ${countOk} AND ${keepsReserved}`,
  )
  const current = (column: SQL) => sql`(SELECT ${column} FROM "stock_levels"
    WHERE "variant_id" = ${variantId} AND "location_id" = ${locationId})`
  // `safety` holds the whole held back part, so a part not given keeps its stored value
  const part = (value: number | undefined, stored: SQL) =>
    value === undefined ? stored : sql`${value}`
  const heldAfter = sql`(${part(safety, sql`"safety" - "damaged" - "quality"`)}
    + ${part(damaged, sql`"damaged"`)} + ${part(quality, sql`"quality"`)})`
  const units = onHand === undefined ? sql`0` : sql`(${onHand} - ${current(sql`"on_hand"`)})`
  const held = current(sql`${heldAfter} - "safety"`)
  // Sellable delta: on_hand delta − held back delta (the bucket is computed from this).
  const delta = sql`(${units} - ${held})`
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

  const moves = [onHand, safety, damaged, quality].some((value) => value !== undefined)
  const stmts: AtomicStatement[] = [
    ensureLevelStatement(input.variantPublicId, input.locationPublicId, ctx.now),
    guardedInsertStatement(
      stockMovements,
      {
        variantId,
        locationId,
        kind: "adjustment",
        quantity: units,
        units,
        held,
        refType: input.refType ?? "manual",
        ...originColumns(ctx, input),
        createdAt: ctx.now,
      },
      // naming the shelf moves nothing, so it leaves no movement
      moves ? fits : sql`${fits} AND 1 = 0`,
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
          onHand,
          safety,
          damaged,
          quality,
          bin: input.bin,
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
        ...(onHand === undefined ? {} : { onHand }),
        safety: heldAfter,
        ...(damaged === undefined ? {} : { damaged }),
        ...(quality === undefined ? {} : { quality }),
        ...(input.bin === undefined ? {} : { bin: input.bin?.trim() || null }),
        version: sql`${stockLevels.version} + 1`,
        updatedAt: ctx.now,
      })
      .where(
        sql`${stockLevels.variantId} = ${variantId} AND ${stockLevels.locationId} = ${locationId}
          AND ${fits}`,
      )
      .toSQL(),
  ]

  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) {
    await classifyLevelMiss(p.db, input.variantPublicId, input.locationPublicId)
    const [row] = await p.db
      .select({ version: stockLevels.version, onHand: stockLevels.onHand })
      .from(stockLevels)
      .where(
        sql`${stockLevels.variantId} = ${variantId} AND ${stockLevels.locationId} = ${locationId}`,
      )
      .limit(1)
    if (expectedOnHand !== undefined && row?.onHand !== expectedOnHand) {
      throw new StockError("CONFLICT", "stock changed since it was counted")
    }
    if (input.version === undefined || row?.version === input.version) {
      throw new StockError("CONFLICT", "on hand cannot go below reserved")
    }
    throw new StockError("CONFLICT", "version conflict: stock changed by another write")
  }
  return { version: input.version === undefined ? null : input.version + 1 }
}
