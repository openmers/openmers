import {
  adminUsers,
  apiKeys,
  appInstallations,
  channelStockLocations,
  fulfillments,
  orders,
  productVariants,
  returns,
  stockLocations,
  stockMovements,
  stockOrders,
} from "@openmers/db"
import { and, desc, eq, lt, type SQL, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import { type StockOrderKind, stockOrderNumber } from "../orders/types"
import { type StockCtx, StockError } from "../types"
import { pageSize } from "./listStockLevels"

export type StockHistoryInput = {
  variantPublicId: string
  locationPublicId?: string
  cursor?: string
  limit?: number
}

export type StockHistoryItem = {
  id: string
  at: number
  kind: (typeof stockMovements.$inferSelect)["kind"]
  location: string
  /** Changes of the physical, the reserved and the held back quantity. */
  onHand: number
  reserved: number
  unavailable: number
  reason: string | null
  note: string | null
  actorType: string | null
  actorName: string | null
  /** The order behind the change, when there is one. */
  order: { publicId: string; number: string } | null
  /** The transfer or purchase order behind it. */
  stockOrder: { publicId: string; number: string; kind: StockOrderKind } | null
}

/** Movements of one variant in the channel's warehouses, newest first; walks the level index prefix. */
export function stockHistoryQuery(
  db: Db,
  channelId: number,
  input: StockHistoryInput & { limit: number },
) {
  const variantId = sql`(SELECT ${productVariants.id} FROM ${productVariants}
    WHERE ${productVariants.publicId} = ${input.variantPublicId})`
  const filters: SQL[] = [sql`${stockMovements.variantId} = ${variantId}`]
  if (input.locationPublicId) filters.push(eq(stockLocations.publicId, input.locationPublicId))
  if (input.cursor) {
    if (!/^\d{1,16}$/.test(input.cursor)) throw new StockError("INVALID_INPUT", "invalid cursor")
    filters.push(lt(stockMovements.id, Number(input.cursor)))
  }
  const refId = stockMovements.refId
  const order = sql`(CASE ${stockMovements.refType}
    WHEN 'order' THEN ${refId}
    WHEN 'reservation' THEN (SELECT o."id" FROM ${orders} o WHERE o."reservation_id" = ${refId})
    WHEN 'fulfillment' THEN (SELECT f."order_id" FROM ${fulfillments} f WHERE f."id" = ${refId})
    WHEN 'return' THEN (SELECT r."order_id" FROM ${returns} r WHERE r."id" = ${refId}) END)`
  return db
    .select({
      id: stockMovements.id,
      at: stockMovements.createdAt,
      kind: stockMovements.kind,
      units: stockMovements.units,
      held: stockMovements.held,
      reason: stockMovements.reason,
      note: stockMovements.note,
      actorType: stockMovements.actorType,
      location: stockLocations.publicId,
      actorName: sql<string | null>`(CASE ${stockMovements.actorType}
        WHEN 'admin' THEN (SELECT a."name" FROM ${adminUsers} a WHERE a."id" = ${stockMovements.actorId})
        WHEN 'app' THEN (SELECT i."name" FROM ${appInstallations} i WHERE i."id" = ${stockMovements.actorId})
        WHEN 'apiKey' THEN (SELECT k."name" FROM ${apiKeys} k WHERE k."id" = ${stockMovements.actorId}) END)`,
      orderId: orders.publicId,
      orderNumber: orders.number,
      stockOrderId: stockOrders.publicId,
      stockOrderKind: stockOrders.kind,
      stockOrderSeq: stockOrders.seq,
    })
    .from(stockMovements)
    .innerJoin(stockLocations, eq(stockLocations.id, stockMovements.locationId))
    .innerJoin(
      channelStockLocations,
      and(
        eq(channelStockLocations.locationId, stockMovements.locationId),
        eq(channelStockLocations.channelId, channelId),
      ),
    )
    .leftJoin(stockOrders, eq(stockOrders.id, stockMovements.stockOrderId))
    .leftJoin(orders, sql`${orders.id} = ${order}`)
    .where(and(...filters))
    .orderBy(desc(stockMovements.id))
    .limit(input.limit + 1)
}

export async function listStockHistory(
  ctx: Pick<StockCtx, "platform" | "channel">,
  input: StockHistoryInput,
): Promise<{ items: StockHistoryItem[]; nextCursor: string | null }> {
  const limit = pageSize(input.limit)
  const rows = await stockHistoryQuery(ctx.platform.db, ctx.channel.id, { ...input, limit })
  const page = rows.slice(0, limit)
  const last = page.at(-1)
  return {
    items: page.map((row) => ({
      id: String(row.id),
      at: row.at,
      kind: row.kind,
      location: row.location,
      // a reservation only moves the reserved count; a sale takes units out of both
      onHand: row.kind === "reservation" || row.kind === "release" ? 0 : row.units,
      reserved: ["reservation", "release", "sale"].includes(row.kind) ? row.units : 0,
      unavailable: row.held ?? 0,
      reason: row.reason,
      note: row.note,
      actorType: row.actorType,
      actorName: row.actorName,
      order: row.orderId ? { publicId: row.orderId, number: String(row.orderNumber) } : null,
      stockOrder:
        row.stockOrderId && row.stockOrderKind && row.stockOrderSeq
          ? {
              publicId: row.stockOrderId,
              number: stockOrderNumber(row.stockOrderKind, row.stockOrderSeq),
              kind: row.stockOrderKind,
            }
          : null,
    })),
    nextCursor: rows.length > limit && last ? String(last.id) : null,
  }
}
