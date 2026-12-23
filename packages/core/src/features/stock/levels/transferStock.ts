import { productVariants, stockLevels, stockMovements } from "@openmers/db"
import { eq, type SQL, sql } from "drizzle-orm"
import { affected, guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { reindexForVariantStatement } from "../../catalog/products/reindexForVariant"
import { variantIdByPublicId } from "../../catalog/products/statements"
import { auditActorOf } from "../../catalog/products/types"
import { linkedLowStockConfig, reserveLowStockStatements } from "../notify/lowStock"
import { type StockCtx, StockError } from "../types"
import { originColumns, type StockOrigin } from "./origin"
import {
  classifyLevelMiss,
  ensureLevelStatement,
  levelGuard,
  loadStockBundles,
  locationIdByPublicId,
} from "./statements"

export type TransferStockInput = StockOrigin & {
  variantPublicId: string
  fromLocationPublicId: string
  toLocationPublicId: string
  /** Units moved; positive. */
  quantity: number
}

/**
 * Moves units between two warehouses in one `atomic()`: both levels, one `transfer` movement on each
 * side and one audit row, or nothing. A return may have come back to a warehouse deleted since, so
 * the source may be deleted. What is reserved in the source stays there (`CONFLICT`). A
 * channel that sells from both warehouses gets no low-stock notice, since its total does not move.
 */
export async function transferStock(ctx: StockCtx, input: TransferStockInput): Promise<void> {
  const { quantity, variantPublicId, fromLocationPublicId, toLocationPublicId } = input
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new StockError("INVALID_INPUT", "quantity must be a positive integer")
  }
  if (fromLocationPublicId === toLocationPublicId) {
    throw new StockError("INVALID_INPUT", "choose two different locations")
  }
  const p = ctx.platform
  await classifyLevelMiss(p.db, variantPublicId, fromLocationPublicId, true)
  await classifyLevelMiss(p.db, variantPublicId, toLocationPublicId)
  const variantId = variantIdByPublicId(variantPublicId)
  const from = locationIdByPublicId(fromLocationPublicId, true)
  const to = locationIdByPublicId(toLocationPublicId)
  const levels = await p.db
    .select({ variantId: productVariants.id, locationId: stockLevels.locationId })
    .from(productVariants)
    .leftJoin(
      stockLevels,
      sql`${stockLevels.variantId} = ${productVariants.id} AND ${stockLevels.locationId} = ${from}`,
    )
    .where(eq(productVariants.publicId, variantPublicId))
    .limit(1)
  const level = levels[0]
  if (!level?.locationId) throw new StockError("CONFLICT", "not enough free stock at the source")
  const [target] = await p.db.all<{ id: number }>(sql`SELECT ${to} AS "id"`)
  const targetId = Number(target?.id)

  const fits = sql`${levelGuard(variantId, from, sql`s."on_hand" - ${quantity} >= s."reserved"`)}
    AND ${levelGuard(variantId, to, sql`1 = 1`)}`
  const movement = (locationId: SQL, units: number) =>
    guardedInsertStatement(
      stockMovements,
      {
        variantId,
        locationId,
        kind: "transfer",
        quantity: units,
        units,
        refType: "manual",
        ...originColumns(ctx, input),
        createdAt: ctx.now,
      },
      fits,
    )
  const change = (locationId: SQL, units: number) =>
    p.db
      .update(stockLevels)
      .set({
        onHand: sql`${stockLevels.onHand} + ${units}`,
        version: sql`${stockLevels.version} + 1`,
        updatedAt: ctx.now,
      })
      .where(
        sql`${stockLevels.variantId} = ${variantId} AND ${stockLevels.locationId} = ${locationId}
          AND ${fits}`,
      )
      .toSQL()
  const bundles = await loadStockBundles(p, level.variantId)
  const lowStock = await linkedLowStockConfig(p.db, ctx.channel.id, ctx.now, [
    level.locationId,
    targetId,
  ])
  const stmts = [
    ensureLevelStatement(variantPublicId, toLocationPublicId, ctx.now),
    movement(from, -quantity),
    movement(to, quantity),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "stock:transfer",
        entityType: "stock_level",
        entityPublicId: variantPublicId,
        channelId: ctx.channel.id,
        after: {
          variant: variantPublicId,
          from: fromLocationPublicId,
          to: toLocationPublicId,
          quantity,
        },
        requestId: ctx.requestId,
      },
      ctx.now,
      fits,
    ),
    // rare enough to reindex always: a channel may sell from only one of the two
    ...[level.variantId, ...bundles.map((bundle) => bundle.id)].map((id) =>
      reindexForVariantStatement(sql`${id}`, ctx.now, fits, ctx.requestId),
    ),
    ...reserveLowStockStatements(
      lowStock,
      [
        { variantId: level.variantId, locationId: level.locationId, quantity },
        { variantId: level.variantId, locationId: targetId, quantity: -quantity },
      ],
      fits,
    ),
    // the source goes last: every condition above still reads it as it was
    change(to, quantity),
    change(from, -quantity),
  ]
  if (!affected(await p.atomic(stmts), stmts.length - 1)) {
    throw new StockError("CONFLICT", "not enough free stock at the source")
  }
}
