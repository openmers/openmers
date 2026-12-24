import { orderEvents } from "@openmers/db"
import { sql } from "drizzle-orm"
import { affected, guardedInsertStatement, type Platform, sqlStatement } from "../../../platform"
import { type OrderAdminCtx, orderAudit, readOrderState } from "../transitions/transitionOrder"
import { OrderError } from "../types"

export const HOLD_REASON_MAX = 500

/** Why nothing more is sent for now; `null` when the order may be shipped. */
export type OrderHold = { reason: string; at: number }

export async function orderHold(
  p: Pick<Platform, "batch">,
  orderPublicId: string,
): Promise<OrderHold | null> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "held_at", "hold_reason" FROM "orders"
      WHERE "public_id" = ${orderPublicId} AND "held_at" IS NOT NULL`),
  ])
  const row = rows[0]
  return row ? { reason: String(row.hold_reason ?? ""), at: Number(row.held_at) } : null
}

/**
 * Stops new shipments of an order (`reason`) or lets them go on again (`null`). Payment, stock and
 * shipments already made stay as they are. The reason is on the order's history, not in the audit log.
 */
export async function setOrderHold(
  ctx: OrderAdminCtx,
  input: { orderPublicId: string; reason: string | null },
): Promise<void> {
  const reason = input.reason?.trim() ?? null
  if (reason !== null && (reason.length === 0 || reason.length > HOLD_REASON_MAX)) {
    throw new OrderError("INVALID_INPUT", `give a reason of up to ${HOLD_REASON_MAX} characters`)
  }
  await readOrderState(ctx, input.orderPublicId)
  const where = sql`"public_id" = ${input.orderPublicId} AND "channel_id" = ${ctx.channelId}
    AND ${
      reason === null
        ? sql`"held_at" IS NOT NULL`
        : sql`"held_at" IS NULL AND "state" = 'placed'
            AND "fulfillment_status" IN ('unfulfilled', 'partially_fulfilled')`
    }`
  const won = sql`EXISTS (SELECT 1 FROM "orders" WHERE ${where})`
  const result = await ctx.platform.atomic([
    guardedInsertStatement(
      orderEvents,
      {
        orderId: sql`(SELECT "id" FROM "orders" WHERE "public_id" = ${input.orderPublicId})`,
        kind: reason === null ? "released" : "held",
        actor: { type: ctx.actor.type, id: ctx.actor.id },
        data: reason === null ? undefined : { reason },
        createdAt: ctx.now,
      },
      won,
    ),
    orderAudit(ctx, input.orderPublicId, { held: reason !== null }, won),
    sqlStatement(sql`UPDATE "orders" SET "held_at" = ${reason === null ? null : ctx.now},
        "hold_reason" = ${reason}, "updated_at" = ${ctx.now} WHERE ${where}`),
  ])
  if (!affected(result, 2)) {
    throw new OrderError(
      "INVALID_TRANSITION",
      reason === null
        ? "The order is not on hold."
        : "The order is on hold already, closed or fully shipped.",
    )
  }
}
