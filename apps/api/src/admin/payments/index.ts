import { contract, RpcError } from "@openmers/contract"
import {
  capturePayment,
  confirmBankTransfer,
  inChunks,
  listMethodMismatches,
  listPendingTransfers,
  markOrderPaid,
  refundOrderCredit,
  refundPayment,
  sqlStatement,
} from "@openmers/core"
import { type SQL, sql } from "drizzle-orm"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { adminScope } from "../accessScope"
import { adminCtx } from "../commerceCtx"
import { customerCondition, customerScope } from "../customers/access"
import { assertChildOrderAccess, assertOrderAccess } from "../orderAccess"

const capture = fromContract(contract.admin.payments.capture)
const refund = fromContract(contract.admin.payments.refund)
const markPaid = fromContract(contract.admin.payments.markPaid)
const refundCredit = fromContract(contract.admin.payments.refundCredit)
const confirmTransfer = fromContract(contract.admin.payments.confirmTransfer)
const pendingTransfers = guardOf(contract.admin.payments.pendingTransfers)
const methodMismatches = guardOf(contract.admin.payments.methodMismatches)

/**
 * Pending transfers and mismatch rows are reservations with no order yet, so the orders policy is
 * evaluated against a view of the reservations shaped like the order settle() will write: channel,
 * company and shipping region from the snapshot, never assigned. `undefined` means no policy.
 * The casts give the view the orders columns' affinity, so comparisons behave as on `orders`.
 */
async function visibleReservations(context: ApiContext): Promise<SQL | undefined> {
  const scope = await adminScope(context, "orders")
  if (scope.kind === "allowAll") return undefined
  return sql`(SELECT "id" FROM (SELECT "id", "channel_id",
      CAST(json_extract("snapshot", '$.companyId') AS INTEGER) AS "company_id",
      CAST(json_extract("snapshot", '$.addresses.shipping.region') AS TEXT) AS "shipping_region",
      NULL AS "assigned_admin_id"
    FROM "checkout_reservations") AS "orders" WHERE ${scope.where})`
}

/** The e-mail of a reservation whose customer is outside the admin's customers policy is hidden. */
async function maskOutsideCustomers<T extends { id: string; email: string | null }>(
  context: ApiContext,
  items: T[],
): Promise<T[]> {
  const scoped = customerCondition(await customerScope(context))
  if (!scoped) return items
  const hidden = await inChunks(items, async (chunk) => {
    const ids = sql.join(
      chunk.map((item) => sql`${item.id}`),
      sql`, `,
    )
    const [rows = []] = await context.platform.batch([
      // a guest reservation (no customerId) has no customer in scope, so it is masked too
      sqlStatement(sql`SELECT "public_id" FROM "checkout_reservations" WHERE "public_id" IN (${ids})
        AND coalesce(json_extract("snapshot", '$.customerId') IN (SELECT "customers"."id" FROM "customers" WHERE ${scoped}), 0) = 0`),
    ])
    return rows.map((row) => String(row.public_id))
  })
  const outside = new Set(hidden)
  return items.map((item) => (outside.has(item.id) ? { ...item, email: null } : item))
}

/** Admin payments (`/rpc/admin/payments/*`): capture, refund and bank-transfer confirmation. */
export const paymentsRoutes = new Hono<RpcEnv>()
  .post("/capture", capture.guard, capture.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    await assertChildOrderAccess(context, "payment", input.id)
    const { ctx, methodOf } = await adminCtx(context)
    const r = await capturePayment(ctx, {
      paymentPublicId: input.id,
      amount: input.amount,
      methodOf,
    })
    return c.json({ ok: true as const, state: r.state }, 200)
  })
  .post("/refund", refund.guard, refund.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    await assertChildOrderAccess(context, "payment", input.id)
    const { ctx, methodOf } = await adminCtx(context)
    const r = await refundPayment(ctx, {
      paymentPublicId: input.id,
      amount: input.amount,
      idempotencyKey: input.idempotencyKey,
      reason: input.reason,
      methodOf,
    })
    return c.json({ refund: r.refundPublicId, state: r.state }, 200)
  })
  .post("/markPaid", markPaid.guard, markPaid.input, async (c) => {
    const { order } = c.req.valid("json")
    await assertOrderAccess(c.var.rpc, order)
    const { ctx, methodOf } = await adminCtx(c.var.rpc)
    const r = await markOrderPaid(ctx, { orderPublicId: order, methodOf })
    return c.json({ payment: r.paymentPublicId, amount: r.amount }, 200)
  })
  .post("/refundCredit", refundCredit.guard, refundCredit.input, async (c) => {
    const { order, ...input } = c.req.valid("json")
    await assertOrderAccess(c.var.rpc, order)
    const { ctx } = await adminCtx(c.var.rpc)
    return c.json(await refundOrderCredit(ctx, { orderPublicId: order, ...input }), 200)
  })
  .post("/confirmTransfer", confirmTransfer.guard, confirmTransfer.input, async (c) => {
    const reservation = c.req.valid("json").reservation
    const visible = await visibleReservations(c.var.rpc)
    if (visible) {
      const [rows = []] = await c.var.rpc.platform.batch([
        sqlStatement(sql`SELECT 1 FROM "checkout_reservations"
          WHERE "public_id" = ${reservation} AND "id" IN ${visible}`),
      ])
      if (rows.length === 0) throw new RpcError("NOT_FOUND")
    }
    const { ctx, methodOf } = await adminCtx(c.var.rpc)
    const r = await confirmBankTransfer(ctx, {
      reservationPublicId: reservation,
      methodOf,
    })
    return c.json({ order: r.orderPublicId, number: r.number, created: r.created }, 200)
  })
  .post("/pendingTransfers", pendingTransfers, async (c) => {
    const rpc = c.var.rpc
    const config = await rpc.commerce.get(rpc.now)
    const methodIds = config.payments
      .all()
      .filter((m) => m.handler.kind === "manual" && !m.handler.settleOnConfirm)
      .map((m) => m.id)
    const items = await listPendingTransfers(rpc.platform, {
      channelId: rpc.ctx.channel.id,
      methodIds,
      reservationIds: await visibleReservations(rpc),
    })
    return c.json({ items: await maskOutsideCustomers(rpc, items) }, 200)
  })
  .post("/methodMismatches", methodMismatches, async (c) => {
    const rpc = c.var.rpc
    const items = await listMethodMismatches(rpc.platform, {
      channelId: rpc.ctx.channel.id,
      reservationIds: await visibleReservations(rpc),
    })
    return c.json({ items }, 200)
  })
