import {
  productTranslations,
  productVariants,
  stockLocations,
  stockOrderItems,
  stockOrders,
  suppliers,
} from "@openmers/db"
import { asc, eq, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import { type StockCtx, StockError } from "../types"
import { stockOrderNumber } from "./types"

export const sourceLocation = alias(stockLocations, "source_location")

/** Order row with its internal ids; for the writes in this folder. */
export async function loadOrder(ctx: Pick<StockCtx, "platform">, publicId: string) {
  const [row] = await ctx.platform.db
    .select()
    .from(stockOrders)
    .where(eq(stockOrders.publicId, publicId))
    .limit(1)
  if (!row) throw new StockError("NOT_FOUND", "stock order not found")
  return row
}

export async function loadItems(ctx: Pick<StockCtx, "platform">, orderId: number) {
  return ctx.platform.db
    .select({
      id: stockOrderItems.id,
      variantId: stockOrderItems.variantId,
      variantPublicId: productVariants.publicId,
      quantity: stockOrderItems.quantity,
      received: stockOrderItems.received,
      rejected: stockOrderItems.rejected,
    })
    .from(stockOrderItems)
    .innerJoin(productVariants, eq(productVariants.id, stockOrderItems.variantId))
    .where(eq(stockOrderItems.stockOrderId, orderId))
}

/** One transfer or purchase order with its lines, for the admin. */
export async function getStockOrder(ctx: Pick<StockCtx, "platform" | "lang">, publicId: string) {
  const db = ctx.platform.db
  const [row] = await db
    .select({
      order: stockOrders,
      source: { id: sourceLocation.publicId, name: sourceLocation.name },
      location: { id: stockLocations.publicId, name: stockLocations.name },
      supplier: { id: suppliers.publicId, name: suppliers.name },
    })
    .from(stockOrders)
    .innerJoin(stockLocations, eq(stockLocations.id, stockOrders.locationId))
    .leftJoin(sourceLocation, eq(sourceLocation.id, stockOrders.sourceLocationId))
    .leftJoin(suppliers, eq(suppliers.id, stockOrders.supplierId))
    .where(eq(stockOrders.publicId, publicId))
    .limit(1)
  if (!row) throw new StockError("NOT_FOUND", "stock order not found")
  const { order } = row
  const items = await db
    .select({
      variantId: productVariants.publicId,
      sku: productVariants.sku,
      productName: sql<
        string | null
      >`(SELECT ${productTranslations.name} FROM ${productTranslations}
        WHERE ${productTranslations.productId} = ${productVariants.productId}
          AND ${productTranslations.channelId} IS NULL
        ORDER BY ${productTranslations.lang} = ${ctx.lang} DESC, ${productTranslations.id} LIMIT 1)`,
      quantity: stockOrderItems.quantity,
      received: stockOrderItems.received,
      rejected: stockOrderItems.rejected,
      unitCost: stockOrderItems.unitCost,
    })
    .from(stockOrderItems)
    .innerJoin(productVariants, eq(productVariants.id, stockOrderItems.variantId))
    .where(eq(stockOrderItems.stockOrderId, order.id))
    .orderBy(asc(stockOrderItems.id))
  return {
    id: order.publicId,
    number: stockOrderNumber(order.kind, order.seq),
    kind: order.kind,
    status: order.status,
    source: row.source,
    supplier: row.supplier,
    location: row.location,
    currency: order.currency,
    reference: order.reference,
    note: order.note,
    carrier: order.carrier,
    trackingNumber: order.trackingNumber,
    expectedAt: order.expectedAt,
    sentAt: order.sentAt,
    finishedAt: order.finishedAt,
    createdAt: order.createdAt,
    version: order.version,
    items: items.map((item) => ({ ...item, productName: item.productName ?? "" })),
  }
}
