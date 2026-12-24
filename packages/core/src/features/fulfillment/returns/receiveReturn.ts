import { type SQL, sql } from "drizzle-orm"
import { lineStock } from "../../../lib/setParts"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import { enqueueStatement } from "../../outbox"
import {
  type BucketThresholds,
  loadLowStockThreshold,
  type StockBundle,
  stockBundlesStatement,
  stockReindexStatements,
  toStockBundles,
} from "../../stock"
import { applyReturnState } from "./applyState"
import { loadReturn, type ReturnRow } from "./loadReturn"
import { type ReturnCtx, ReturnError } from "./types"

export type RestockDecision = { orderLinePublicId: string; restockable: boolean }

export type ReceiveReturnInput = {
  returnPublicId: string
  /** Per-line override of the stored `restockable` flag. */
  restock?: readonly RestockDecision[]
}

type LineStock = {
  id: number
  public_id: string
  variant_id: number
  location_id: number | null
  quantity: number
  stock_units: number
}

/**
 * approved → received, one `atomic()`: restockable lines go back to `on_hand` with a `return`
 * movement (`ref_type = 'return'`), then the refund is queued as a separate outbox step,
 * unless a replacement is sent for the goods.
 * `completesOrder`: with this one, the received returns cover every order line in full. It is
 * decided in SQL inside the same `atomic()` (two guarded inserts, exactly one writes), so of
 * two concurrent receives only the later one sees the other as received and carries the flag.
 */
export async function receiveReturn(ctx: ReturnCtx, input: ReceiveReturnInput): Promise<void> {
  const ret = await loadReturn(ctx, input.returnPublicId)
  const ofOrder = sql`l."order_id" = ${ret.orderId}`
  const [rows = [], bundleRows = []] = await ctx.platform.batch([
    // one row per stock row behind a line: a set has one per component; a line that left from
    // several warehouses comes back to the first one (`min(sp.key)` picks that row's location)
    sqlStatement(sql`SELECT l."id", l."public_id", ${lineStock.locationId} AS "location_id",
        l."quantity", sum(${lineStock.units}) AS "stock_units", ${lineStock.variantId} AS "variant_id",
        min(sp."key") AS "first"
      FROM "order_lines" l ${lineStock.join} WHERE ${ofOrder}
      GROUP BY l."id", ${lineStock.variantId}, CASE WHEN l."stock_sources" IS NULL THEN sp."key" END`),
    // packs and sets sold from those variants: their bucket follows the restocked one
    stockBundlesStatement(
      (id) => sql`${id} IN (SELECT ${lineStock.variantId}
        FROM "order_lines" l ${lineStock.join} WHERE ${ofOrder})`,
    ),
  ])
  const restock: RestockContext = {
    bundles: toStockBundles(bundleRows),
    channelId: ctx.channelId,
    thresholds: { low: await loadLowStockThreshold(ctx.platform.db, ctx.channelId) },
    now: ctx.now,
    requestId: ctx.requestId,
  }
  // runs before this return's own state update, so it is counted by id
  const completes = sql`NOT EXISTS (SELECT 1 FROM "order_lines" l
    WHERE l."order_id" = ${ret.orderId} AND l."quantity" > COALESCE((
      SELECT SUM(json_extract(j.value, '$.quantity')) FROM "returns" r, json_each(r."lines") j
      WHERE r."order_id" = ${ret.orderId} AND (r."state" = 'received' OR r."id" = ${ret.id})
        AND json_extract(j.value, '$.order_line_id') = l."id"), 0))`
  // goods that are replaced are not paid back as well
  const refunds = sql`NOT EXISTS (SELECT 1 FROM "draft_orders" WHERE "return_id" = ${ret.id})`
  const refundEvent = (completesOrder: boolean, when: SQL) =>
    enqueueStatement(
      ctx.platform.db,
      {
        kind: "event",
        event: "return.refund_requested",
        payload: {
          return: ret.publicId,
          order: ret.orderPublicId,
          kind: ret.kind,
          completesOrder,
          lines: ret.lines.map((line) => ({
            orderLineId: line.orderLineId,
            quantity: line.quantity,
          })),
        },
      },
      ctx.now,
      when,
    )
  const byPublic = new Map<string, number>()
  for (const row of rows as LineStock[]) {
    byPublic.set(String(row.public_id), Number(row.id))
  }
  const overrides = new Map<number, boolean>()
  for (const decision of input.restock ?? []) {
    const id = byPublic.get(decision.orderLinePublicId)
    if (id === undefined) {
      throw new ReturnError("INVALID_INPUT", "line does not belong to the order")
    }
    overrides.set(id, decision.restockable)
  }
  await applyReturnState(ctx, {
    ret,
    to: "received",
    extra: (won) => [
      ...restockStatements(ret, rows as LineStock[], overrides, restock, won),
      refundEvent(true, sql`${won} AND ${refunds} AND ${completes}`),
      refundEvent(false, sql`${won} AND ${refunds} AND NOT ${completes}`),
    ],
  })
}

/** Stock units for `returned` of `ordered` line items; null when nothing sane can be restocked. */
export function restockUnits(returned: number, ordered: number, stockUnits: number): number | null {
  if (!(ordered > 0)) return null
  const units = Math.round((returned * stockUnits) / ordered)
  return Number.isSafeInteger(units) && units > 0 ? units : null
}

type RestockContext = {
  bundles: StockBundle[]
  channelId: number
  thresholds: BucketThresholds
  now: number
  requestId: string
}

/**
 * `on_hand + units` and one `return` movement per restocked line; `units` mirrors the order line
 * ratio. A bucket change (the variant's, a pack's or a set's) queues a reindex, as a stock adjust does.
 */
function restockStatements(
  ret: ReturnRow,
  rows: readonly LineStock[],
  overrides: Map<number, boolean>,
  { now, ...restock }: RestockContext,
  when: SQL,
): AtomicStatement[] {
  const out: AtomicStatement[] = []
  for (const line of ret.lines) {
    if (!(overrides.get(line.orderLineId) ?? line.restockable)) continue
    for (const row of rows) {
      if (Number(row.id) !== line.orderLineId || row.location_id == null) continue
      const units = restockUnits(line.quantity, Number(row.quantity), Number(row.stock_units))
      if (units === null) continue
      // no stock_levels row (deleted / never created): neither movement nor update is written
      const guard = sql`${when} AND EXISTS (SELECT 1 FROM "stock_levels"
      WHERE "variant_id" = ${row.variant_id} AND "location_id" = ${row.location_id})`
      out.push(
        sqlStatement(sql`INSERT INTO "stock_movements"
        ("variant_id", "location_id", "kind", "quantity", "units", "ref_type", "ref_id", "created_at")
        SELECT ${row.variant_id}, ${row.location_id}, 'return', ${units}, ${units},
          'return', ${ret.id}, ${now} WHERE ${guard}`),
        // before the update: the guard reads the sellable before the write
        ...stockReindexStatements(Number(row.variant_id), units, restock.bundles, {
          ...restock,
          locationId: Number(row.location_id),
          now,
          guard,
        }),
        sqlStatement(sql`UPDATE "stock_levels" SET "on_hand" = "on_hand" + ${units},
          "version" = "version" + 1, "updated_at" = ${now}
        WHERE "variant_id" = ${row.variant_id} AND "location_id" = ${row.location_id}
          AND ${when}`),
      )
    }
  }
  return out
}
