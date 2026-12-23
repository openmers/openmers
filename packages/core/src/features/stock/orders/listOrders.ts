import { stockLocations, stockOrderItems, stockOrders, suppliers } from "@openmers/db"
import { and, desc, eq, inArray, lt, type SQL, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import { pageSize } from "../levels/listStockLevels"
import { type StockCtx, StockError } from "../types"
import { sourceLocation } from "./readOrder"
import { type StockOrderKind, type StockOrderStatus, stockOrderNumber } from "./types"

export type ListStockOrdersInput = {
  kind: StockOrderKind
  status?: StockOrderStatus
  cursor?: string
  limit?: number
  /** Channels the reader may see; an order shows when one of them sells from its warehouse. */
  channelIds?: readonly number[]
}

export function listStockOrdersQuery(db: Db, input: ListStockOrdersInput & { limit: number }) {
  const filters: SQL[] = [eq(stockOrders.kind, input.kind)]
  if (input.status) filters.push(eq(stockOrders.status, input.status))
  if (input.cursor) {
    if (!/^\d{1,16}$/.test(input.cursor)) throw new StockError("INVALID_INPUT", "invalid cursor")
    filters.push(lt(stockOrders.seq, Number(input.cursor)))
  }
  if (input.channelIds) {
    const channels = input.channelIds.length > 0 ? [...input.channelIds] : [0]
    const ends = sql`c."location_id" IN (${stockOrders.locationId}, ${stockOrders.sourceLocationId})`
    // a warehouse no channel sells from belongs to everyone, as in the locations list
    filters.push(sql`(EXISTS (SELECT 1 FROM "channel_stock_locations" c
      WHERE ${inArray(sql`c."channel_id"`, channels)} AND ${ends})
      OR NOT EXISTS (SELECT 1 FROM "channel_stock_locations" c WHERE ${ends}))`)
  }
  const sum = (
    column: SQL,
  ) => sql<number>`(SELECT coalesce(sum(${column}), 0) FROM ${stockOrderItems}
    WHERE ${stockOrderItems.stockOrderId} = ${stockOrders.id})`
  return db
    .select({
      id: stockOrders.publicId,
      seq: stockOrders.seq,
      status: stockOrders.status,
      source: sourceLocation.name,
      supplier: suppliers.name,
      location: stockLocations.name,
      reference: stockOrders.reference,
      expectedAt: stockOrders.expectedAt,
      createdAt: stockOrders.createdAt,
      units: sum(sql`${stockOrderItems.quantity}`),
      done: sum(sql`${stockOrderItems.received} + ${stockOrderItems.rejected}`),
    })
    .from(stockOrders)
    .innerJoin(stockLocations, eq(stockLocations.id, stockOrders.locationId))
    .leftJoin(sourceLocation, eq(sourceLocation.id, stockOrders.sourceLocationId))
    .leftJoin(suppliers, eq(suppliers.id, stockOrders.supplierId))
    .where(and(...filters))
    .orderBy(desc(stockOrders.seq))
    .limit(input.limit + 1)
}

/** Transfers or purchase orders, newest first. */
export async function listStockOrders(
  ctx: Pick<StockCtx, "platform">,
  input: ListStockOrdersInput,
) {
  const limit = pageSize(input.limit)
  const rows = await listStockOrdersQuery(ctx.platform.db, { ...input, limit })
  const page = rows.slice(0, limit)
  return {
    items: page.map(({ seq, units, done, source, supplier, ...row }) => ({
      ...row,
      number: stockOrderNumber(input.kind, seq),
      from: source ?? supplier,
      units: Number(units),
      done: Number(done),
    })),
    nextCursor: rows.length > limit ? String(page.at(-1)?.seq) : null,
  }
}
