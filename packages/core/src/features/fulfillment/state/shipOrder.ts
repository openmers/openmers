import { orders } from "@openmers/db"
import { sql } from "drizzle-orm"
import { sqlStatement } from "../../../platform"
import { allowAllScope, type CompiledScope, withScope } from "../../auth"
import { shippableQuantitySql } from "../../orders/queries/returnableSql"
import { createFulfillment } from "../create/createFulfillment"
import { type FulfillmentCtx, FulfillmentError } from "../types"
import { markDelivered } from "./markDelivered"
import { markShipped } from "./markShipped"

type OrderInput = {
  orderPublicId: string
  /** Admin record-level policy; absent means unrestricted. */
  scope?: CompiledScope
}

async function loadOrder(ctx: FulfillmentCtx, input: OrderInput) {
  const where = withScope(input.scope ?? allowAllScope(), {
    table: orders,
    where: sql`"orders"."public_id" = ${input.orderPublicId} AND "orders"."channel_id" = ${ctx.channelId}`,
  }).where
  const [orderRows = [], lines = [], shipments = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "orders"."held_at" FROM "orders" WHERE ${where ?? sql`1 = 1`}`),
    sqlStatement(sql`SELECT l."id", ${shippableQuantitySql} AS "quantity" FROM "order_lines" l
      JOIN "orders" ON "orders"."id" = l."order_id" WHERE ${where ?? sql`1 = 1`} ORDER BY l."id"`),
    sqlStatement(sql`SELECT f."public_id", f."state", f."tracking_number" FROM "fulfillments" f
      JOIN "orders" ON "orders"."id" = f."order_id"
      WHERE ${where ?? sql`1 = 1`} AND f."kind" = 'physical' ORDER BY f."id"`),
  ])
  const order = orderRows[0]
  if (!order) throw new FulfillmentError("NOT_FOUND", "order not found")
  return {
    held: order.held_at != null,
    left: lines
      .map((line) => ({ id: Number(line.id), quantity: Number(line.quantity) }))
      .filter((line) => line.quantity > 0),
    shipments: shipments.map((row) => ({
      id: String(row.public_id),
      state: String(row.state),
      tracked: row.tracking_number != null,
    })),
  }
}

/**
 * Sends the whole order: what is on no shipment yet gets one, then every waiting shipment is marked
 * shipped. A failure half way leaves a waiting shipment, which the next call picks up.
 */
export async function shipOrder(
  ctx: FulfillmentCtx,
  input: OrderInput & { carrier?: string; trackingNumber?: string },
): Promise<{ shipped: number }> {
  const order = await loadOrder(ctx, input)
  if (order.held) throw new FulfillmentError("NOT_FULFILLABLE", "order is on hold")
  const parcel = { carrier: input.carrier, trackingNumber: input.trackingNumber }
  const waiting = order.shipments.filter((shipment) => shipment.state === "pending")
  if (order.left.length > 0) {
    const { publicId } = await createFulfillment(ctx, { ...input, lines: order.left })
    waiting.push({ id: publicId, state: "pending", tracked: true })
  }
  if (waiting.length === 0) {
    throw new FulfillmentError("NOT_FULFILLABLE", "nothing is left to ship")
  }
  for (const { id, tracked } of waiting) {
    // a parcel that already has its number keeps it
    await markShipped(ctx, { fulfillmentPublicId: id, ...(tracked ? {} : parcel) })
  }
  return { shipped: waiting.length }
}

/** Marks every shipment of the order that is on its way as delivered. */
export async function deliverOrder(
  ctx: FulfillmentCtx,
  input: OrderInput,
): Promise<{ delivered: number }> {
  const { shipments } = await loadOrder(ctx, input)
  const sent = shipments.filter((shipment) => shipment.state === "shipped")
  if (sent.length === 0) throw new FulfillmentError("NOT_FULFILLABLE", "nothing is on its way")
  for (const { id } of sent) await markDelivered(ctx, { fulfillmentPublicId: id })
  return { delivered: sent.length }
}
