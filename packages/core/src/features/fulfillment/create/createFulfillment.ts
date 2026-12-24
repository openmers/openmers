import { fulfillmentLines, fulfillments, orders } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { lineStock } from "../../../lib/setParts"
import {
  type AtomicStatement,
  affected,
  guardedInsertStatement,
  sqlStatement,
} from "../../../platform"
import { enqueueWebhookStatements } from "../../apps/webhooks/enqueueWebhook"
import { auditStatement } from "../../audit"
import { allowAllScope, type CompiledScope, withScope } from "../../auth"
import { auditActorOf } from "../../customers/account/auditActor"
import { newPublicId } from "../../ids"
import { refreshFulfillmentState } from "../../orders"
import { enqueueStatement } from "../../outbox"
import { cashOnDelivery } from "../../payments/handlers/cashOnDelivery"
import { payByInvoice } from "../../payments/handlers/payByInvoice"
import { lowStockConfig, StockError, type StockLine } from "../../stock"
import { getFulfillmentHandler } from "../handlers/registry"
import { type FulfillmentCtx, FulfillmentError } from "../types"
import { carrierPage } from "./carrierPage"
import { commitStockHolds, commitStockStatements } from "./commitStock"
import { shippedLines, splitColumns } from "./shippedStock"

export type FulfillmentLineInput = {
  orderLinePublicId?: string
  id?: number
  quantity: number
}

export type CreateFulfillmentInput = {
  orderPublicId: string
  lines: FulfillmentLineInput[]
  /** Internal location id; defaults to the first line's snapshot location. */
  locationId?: number
  carrier?: string
  trackingNumber?: string
  /** The carrier's page for this parcel; see `carrierPage`. */
  trackingUrl?: string
  /** Admin record-level policy; absent means unrestricted. */
  scope?: CompiledScope
}

export type CreateFulfillmentResult = { publicId: string }

type LineRow = {
  id: number
  public_id: string
  variant_id: number
  location_id: number | null
  quantity: number
  stock_units: number
  fulfillment_type: string
  fulfilled: number
  split: unknown
  shipped: unknown
}

// Paid orders ship; a cash-on-delivery order or one paid later by invoice ships while `awaiting`.
// Reads the row aliased `"orders"`, so it fits the read query and the write guard alike.
const fulfillablePaymentSql = sql`("orders"."payment_status" IN ('paid', 'partially_refunded')
  OR ("orders"."payment_status" = 'awaiting' AND EXISTS (SELECT 1 FROM "checkout_reservations" r
    JOIN "payment_methods" m ON m."id" = r."payment_method_id"
    WHERE r."id" = "orders"."reservation_id" AND m."handler_code" IN (${cashOnDelivery.code}, ${payByInvoice.code}))))`

/**
 * Shipment creation (10-kargo §2), one `atomic()`: fulfillment + lines, committed stock
 * (`on_hand −`, `reserved −`, `sale` movements, reusing the stock statements), the cached
 * fulfillment column, the `order.fulfilled` outbox event and an audit row. Only physical lines;
 * digital entitlements are a later slice.
 */
export async function createFulfillment(
  ctx: FulfillmentCtx,
  input: CreateFulfillmentInput,
): Promise<CreateFulfillmentResult> {
  const where = withScope(input.scope ?? allowAllScope(), {
    table: orders,
    where: sql`"orders"."public_id" = ${input.orderPublicId} AND "orders"."channel_id" = ${ctx.channelId}`,
  }).where
  const [orderRows = [], lineRows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "orders"."id", "orders"."state", ${fulfillablePaymentSql} AS "payable",
        "orders"."reservation_id", "orders"."stock_exception", "orders"."held_at" FROM "orders" WHERE ${where ?? sql`1 = 1`}`),
    // one row per stock row behind a line: a set has one per component
    sqlStatement(sql`SELECT l."id", l."public_id", ${lineStock.locationId} AS "location_id",
        l."quantity", ${lineStock.variantId} AS "variant_id", ${lineStock.units} AS "stock_units",
        l."fulfillment_type", ${splitColumns},
        coalesce((SELECT sum(fl."quantity") FROM "fulfillment_lines" fl
          JOIN "fulfillments" f ON f."id" = fl."fulfillment_id"
          WHERE fl."order_line_id" = l."id" AND f."state" <> 'cancelled'), 0) AS "fulfilled"
      FROM "order_lines" l ${lineStock.join} JOIN "orders" ON "orders"."id" = l."order_id"
      WHERE ${where ?? sql`1 = 1`} ORDER BY l."id"`),
  ])
  const order = orderRows[0]
  if (!order) throw new FulfillmentError("NOT_FOUND", "order not found")
  if (order.state === "cancelled" || !Number(order.payable)) {
    throw new FulfillmentError("NOT_FULFILLABLE", "order is not paid or is cancelled")
  }
  if (order.held_at != null) throw new FulfillmentError("NOT_FULFILLABLE", "order is on hold")
  const byId = new Map<number, LineRow>()
  for (const row of lineRows as LineRow[]) byId.set(Number(row.id), { ...row, id: Number(row.id) })
  const requested = aggregate(input.lines, byId)
  const shipment = shippedLines(requested, lineRows as LineRow[])
  const allocation = shipment.stock.map(
    ({ units, ...at }): StockLine => ({ ...at, quantity: units }),
  )

  const publicId = newPublicId("ful_")
  const orderId = Number(order.id)
  const exception = Number(order.stock_exception) === 1
  const locationId = input.locationId ?? allocation[0]?.locationId ?? null
  const orderGuard = sql`EXISTS (SELECT 1 FROM "orders" WHERE "id" = ${orderId}
    AND "state" <> 'cancelled' AND "held_at" IS NULL AND "stock_exception" = ${exception ? 1 : 0} AND ${fulfillablePaymentSql})`
  // The shipment row only exists when its stock commit holds and every line still fits, so a
  // shortage or a concurrent shipment of the same lines writes nothing; later writes hang on `won`.
  const holds = commitStockHolds(allocation, exception)
  const fits = sql.join(
    shipment.lines.map((line) =>
      // a split line's units were chosen from what was left, so nothing may ship in between
      line.sources
        ? sql`${shippedSql(line.id)} = ${Number(byId.get(line.id)?.fulfilled)}`
        : remainingFits(line.id, line.quantity),
    ),
    sql` AND `,
  )
  const won = sql`EXISTS (SELECT 1 FROM "fulfillments" WHERE "public_id" = ${publicId})`
  const payload = { order: input.orderPublicId, fulfillment: publicId }
  const stmts: AtomicStatement[] = [
    guardedInsertStatement(
      fulfillments,
      {
        publicId,
        orderId,
        locationId,
        kind: "physical",
        state: "pending",
        handlerCode: "manual",
        carrier: input.carrier,
        trackingNumber: input.trackingNumber,
        trackingUrlTemplate: await carrierPage(ctx, input),
        createdAt: ctx.now,
        updatedAt: ctx.now,
      },
      sql`${orderGuard} AND ${fits}${holds ? sql` AND ${holds}` : sql``}`,
    ),
    ...shipment.lines.map((line) =>
      guardedInsertStatement(
        fulfillmentLines,
        {
          fulfillmentId: sql`(SELECT "id" FROM "fulfillments" WHERE "public_id" = ${publicId})`,
          orderLineId: line.id,
          quantity: line.quantity,
          stockSources: line.sources ?? undefined,
        },
        sql`${won} AND ${remainingFits(line.id, line.quantity)}`,
      ),
    ),
    ...commitStockStatements(
      allocation,
      publicId,
      ctx.now,
      won,
      {
        ...lowStockConfig(ctx.platform.db, ctx.channelId, ctx.now),
      },
      exception,
    ),
    refreshFulfillmentState(orderId, ctx.now, won),
    enqueueStatement(
      ctx.platform.db,
      { kind: "event", event: "order.fulfilled", payload },
      ctx.now,
      won,
    ),
    ...(await enqueueWebhookStatements(ctx.platform, {
      topic: "order.fulfilled",
      payload,
      now: ctx.now,
      when: won,
    })),
    auditStatement(
      ctx.platform.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "orders:write",
        entityType: "fulfillment",
        entityPublicId: publicId,
        channelId: ctx.channelId,
        after: { order: input.orderPublicId, state: "pending", lines: requested },
        requestId: ctx.requestId,
      },
      ctx.now,
      won,
    ),
  ]
  const result = await ctx.platform.atomic(stmts)
  if (!affected(result, 0)) {
    const [short = []] = holds
      ? await ctx.platform.batch([
          sqlStatement(sql`SELECT 1 AS "short" WHERE NOT (${holds}) AND ${fits}`),
        ])
      : []
    if (short[0]) throw new StockError("INSUFFICIENT_STOCK", "insufficient stock")
    throw new FulfillmentError("CONFLICT", "order state changed")
  }
  await getFulfillmentHandler("manual")?.prepare?.({ fulfillmentPublicId: publicId, now: ctx.now })
  return { publicId }
}

/** One insert per order line; duplicate inputs are summed, then bounded by the remaining quantity. */
function aggregate(input: FulfillmentLineInput[], byId: Map<number, LineRow>) {
  const sums = new Map<number, number>()
  for (const item of input) {
    const line = item.orderLinePublicId
      ? [...byId.values()].find((l) => l.public_id === item.orderLinePublicId)
      : byId.get(Number(item.id))
    if (!line) throw new FulfillmentError("INVALID_INPUT", "line does not belong to the order")
    if (line.fulfillment_type !== "physical") {
      throw new FulfillmentError("INVALID_INPUT", "digital line cannot be shipped here")
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      throw new FulfillmentError("INVALID_INPUT", "quantity must be a positive integer")
    }
    const next = (sums.get(line.id) ?? 0) + item.quantity
    if (next > line.quantity - Number(line.fulfilled)) {
      throw new FulfillmentError("INVALID_INPUT", "quantity exceeds the remaining amount")
    }
    sums.set(line.id, next)
  }
  if (sums.size === 0) throw new FulfillmentError("INVALID_INPUT", "no lines")
  return [...sums].map(([id, quantity]) => ({ id, quantity }))
}

/** Whether `quantity` still fits in the line's remaining (not yet shipped) ordered quantity. */
function remainingFits(orderLineId: number, quantity: number): SQL {
  return sql`${quantity} <= (SELECT l."quantity" FROM "order_lines" l WHERE l."id" = ${orderLineId})
    - ${shippedSql(orderLineId)}`
}

/** Pieces of the line on shipments that were not cancelled. */
function shippedSql(orderLineId: number): SQL {
  return sql`coalesce((SELECT sum(fl."quantity") FROM "fulfillment_lines" fl
    JOIN "fulfillments" f ON f."id" = fl."fulfillment_id"
    WHERE fl."order_line_id" = ${orderLineId} AND f."state" <> 'cancelled'), 0)`
}
