import { type SQL, sql } from "drizzle-orm"
import { sqlStatement } from "../../../platform"
// direct file imports: the payments index re-exports the webhook, which imports checkout → orders
import { CAPTURE_CLAIM_MS } from "../../payments/admin/adminPayments"
import {
  type ReleaseFailure,
  releaseAuthorizations,
} from "../../payments/admin/releaseAuthorizations"
import type { HandlerArgs, PaymentHandler } from "../../payments/port/paymentHandler"
import { createRefund, type RefundOutcome } from "../../payments/refunds/createRefund"
import { openAdminRefunds } from "../../payments/refunds/ledger"
import { buildOrderCancelUsageStatements } from "../../promotions"
import { releaseStatements, type StockLine } from "../../stock"
import { restoreOrderCredit } from "../../storeCredit"
import { applyTransition } from "../transitions/applyTransition"
import { type OrderAdminCtx, orderAudit } from "../transitions/transitionOrder"
import { OrderError } from "../types"

export type CancelOrderInput = {
  orderPublicId: string
  reason?: string
  /** The method a payment was made with (registry lookup by `payment_method_id`). */
  methodOf: (methodId: number) => { handler: PaymentHandler; args: HandlerArgs } | undefined
  /** Customer self-service: another customer's order is `NOT_FOUND`; see `selfCancelSql`. */
  customerId?: number
}

/** A payment whose refund could not be started; the admin retries or records it manually. */
export type CancelRefundFailure = { paymentPublicId: string; error: string }

export type CancelOrderResult = {
  cancelled: boolean
  refunds: RefundOutcome[]
  failedRefunds: CancelRefundFailure[]
  /** Uncaptured card amounts the provider did not give back. */
  failedReleases: ReleaseFailure[]
}

/**
 * Cancellation (07-siparis §5): `placed → cancelled` in one `atomic()` that also releases the
 * order's reserved stock, then a refund is started for every settled payment with a remaining
 * balance (an `unknown` provider outcome stays for reconciliation; the order stays cancelled).
 * An amount only authorized on the card is given back uncaptured (`releaseAuthorizations`).
 * A refund that throws is recorded in `failedRefunds` and the remaining payments are still tried.
 * Only unfulfilled orders: shipment-aware partial release comes with fulfillment.
 * Cancelling an already cancelled order skips the transition and retries credit and refunds.
 *
 * Stock was reserved either under the reservation (normal) or under the order (late settlement);
 * both release sets are added and the stock guard makes the non-matching one a no-op, so no extra
 * read decides it. A late order with `stock_exception` holds nothing and releases nothing.
 */
/** A corrupt snapshot releases nothing but is logged, since its reserved stock stays held. */
export function parseSnapshotAllocation(value: unknown): StockLine[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(String(value))
  } catch {
    // fixed text: a JSON SyntaxError message quotes the raw snapshot
    console.warn("[orders.cancel] reservation snapshot is not valid JSON")
    return []
  }
  const allocation =
    parsed && typeof parsed === "object" ? (parsed as { allocation?: unknown }).allocation : null
  if (Array.isArray(allocation)) return allocation as StockLine[]
  console.warn("[orders.cancel] reservation snapshot has no allocation array")
  return []
}

/**
 * Write-time guard of a customer's own cancel, on the `"orders"` row: nothing shipped, no money
 * authorized or settled, and no payment attempt still open (it could settle after the cancel).
 * A capture committed first makes the cancel a no-op; one committed after lands on a cancelled order.
 */
function selfCancelSql(customerId: number): SQL {
  return sql`"orders"."customer_id" = ${customerId} AND "orders"."fulfillment_status" = 'unfulfilled'
    AND NOT EXISTS (SELECT 1 FROM "payments" p WHERE p."order_id" = "orders"."id"
      AND p."state" IN ('authorized', 'settled'))
    AND NOT EXISTS (SELECT 1 FROM "pending_payments" pp
      WHERE pp."reservation_id" = "orders"."reservation_id" AND pp."state" = 'pending')`
}

/** A used gift card is spent money: the order it was bought with cannot be cancelled and refunded. */
function usedGiftCardSql(): SQL {
  return sql`EXISTS (SELECT 1 FROM "gift_cards" g JOIN "order_lines" gl ON gl."id" = g."order_line_id"
    WHERE gl."order_id" = "orders"."id" AND g."status" = 'redeemed')`
}

function liveCaptureSql(now: number): SQL {
  return sql`EXISTS (SELECT 1 FROM "payments" p WHERE p."order_id" = "orders"."id"
    AND p."capture_claimed_at" IS NOT NULL AND p."capture_claimed_at" > ${now - CAPTURE_CLAIM_MS})`
}

export async function cancelOrder(
  ctx: OrderAdminCtx,
  input: CancelOrderInput,
): Promise<CancelOrderResult> {
  const self = input.customerId === undefined ? undefined : selfCancelSql(input.customerId)
  const owner =
    input.customerId === undefined ? sql`` : sql` AND o."customer_id" = ${input.customerId}`
  const [orders = [], payments = [], allowed = [], claims = [], used = []] =
    await ctx.platform.batch([
      sqlStatement(sql`SELECT o."id", o."state", o."fulfillment_status", o."reservation_id",
        r."snapshot" FROM "orders" o JOIN "checkout_reservations" r ON r."id" = o."reservation_id"
      WHERE o."public_id" = ${input.orderPublicId} AND o."channel_id" = ${ctx.channelId}${owner}`),
      // open admin refunds may still settle: refunding them again would exceed the payment
      sqlStatement(sql`SELECT p."public_id", p."payment_method_id",
        p."amount" - p."refunded_amount" - p."external_refunded_amount"
          - ${openAdminRefunds(sql`p."id"`)} AS "remaining"
      FROM "payments" p JOIN "orders" o ON o."id" = p."order_id"
      WHERE o."public_id" = ${input.orderPublicId} AND p."state" = 'settled' ORDER BY p."id"`),
      sqlStatement(sql`SELECT 1 AS "ok" FROM "orders" WHERE "public_id" = ${input.orderPublicId}
      AND ${self ?? sql`1 = 1`}`),
      sqlStatement(sql`SELECT 1 AS "ok" FROM "orders" WHERE "public_id" = ${input.orderPublicId}
      AND ${liveCaptureSql(ctx.now)}`),
      sqlStatement(sql`SELECT 1 AS "ok" FROM "orders" WHERE "public_id" = ${input.orderPublicId}
      AND ${usedGiftCardSql()}`),
    ])
  const o = orders[0]
  if (!o) throw new OrderError("NOT_FOUND", "order not found")
  // an admin cancel of a cancelled order resumes the credit and refund steps a crash left undone
  const resumed = o.state === "cancelled" && input.customerId === undefined
  if (o.state !== "placed" && !resumed) {
    throw new OrderError("INVALID_TRANSITION", "order is not open")
  }
  if (o.fulfillment_status !== "unfulfilled") {
    throw new OrderError("INVALID_TRANSITION", "order is already being fulfilled")
  }
  if (used[0]) {
    throw new OrderError("INVALID_TRANSITION", "a gift card bought with this order has been used")
  }
  if (claims[0]) throw new OrderError("CONFLICT", "a payment capture is in progress")
  if (!allowed[0])
    throw new OrderError("INVALID_TRANSITION", "order has a payment held or in progress")
  if (!resumed) {
    const cancelled = await transitionToCancelled(ctx, input, o, self)
    if (!cancelled) return { cancelled, refunds: [], failedRefunds: [], failedReleases: [] }
  }

  // credit and refunds are idempotent (order + reason, `cancel:<payment>` key), so a retry is safe
  let creditError: unknown
  let restored = 0
  try {
    ;({ restored } = await restoreOrderCredit(ctx.platform, {
      orderId: Number(o.id),
      reason: "Order cancelled",
      now: ctx.now,
      actor: ctx.actor,
      requestId: ctx.requestId,
    }))
  } catch (error) {
    creditError = error
  }

  const refunds: RefundOutcome[] = []
  const failedRefunds: CancelRefundFailure[] = []
  for (const p of payments) {
    const remaining = Number(p.remaining)
    const method = input.methodOf(Number(p.payment_method_id))
    // no provider refund: the admin records a manual refund (06 §5)
    if (remaining <= 0 || !method?.handler.refund) continue
    const paymentPublicId = String(p.public_id)
    try {
      refunds.push(
        await createRefund(ctx, {
          paymentPublicId,
          amount: remaining,
          idempotencyKey: `cancel:${paymentPublicId}`,
          reason: input.reason ?? "order cancelled",
          handler: method.handler,
          args: method.args,
        }),
      )
    } catch (error) {
      failedRefunds.push({
        paymentPublicId,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
  const holds = await releaseAuthorizations(
    ctx,
    { id: Number(o.id), publicId: input.orderPublicId },
    input.methodOf,
  )
  // surfaced only after the refunds ran; a retry restores the credit
  if (creditError !== undefined) throw creditError
  // a resume with nothing left to do is a repeated cancel, refused as before
  const touched =
    restored + refunds.length + failedRefunds.length + holds.released.length + holds.failed.length
  if (resumed && touched === 0) {
    throw new OrderError("INVALID_TRANSITION", "order is not open")
  }
  return { cancelled: true, refunds, failedRefunds, failedReleases: holds.failed }
}

/** `placed → cancelled` with the stock and promotion usage release and audit row in one `atomic()`. */
async function transitionToCancelled(
  ctx: OrderAdminCtx,
  input: CancelOrderInput,
  o: Record<string, unknown>,
  self: SQL | undefined,
): Promise<boolean> {
  const unfulfilled = sql`"orders"."fulfillment_status" = 'unfulfilled'`
  const noLiveCapture = sql`NOT (${liveCaptureSql(ctx.now)})`
  const allocation = parseSnapshotAllocation(o.snapshot)
  const when = self === undefined ? unfulfilled : sql`${self} AND ${unfulfilled}`
  const cancelled = await applyTransition(ctx, {
    orderPublicId: input.orderPublicId,
    from: "placed",
    to: "cancelled",
    actor: { type: ctx.actor.type, id: ctx.actor.id },
    data: input.reason ? { reason: input.reason } : undefined,
    when: sql`${when} AND ${noLiveCapture} AND NOT ${usedGiftCardSql()}`,
    extra: (won) => [
      ...(allocation.length > 0
        ? [
            ...releaseStatements(
              allocation,
              { type: "reservation", id: Number(o.reservation_id) },
              ctx.now,
              won,
            ),
            ...releaseStatements(allocation, { type: "order", id: Number(o.id) }, ctx.now, won),
          ]
        : []),
      // coupon usage comes back so usage and per-customer limits can be used again
      ...buildOrderCancelUsageStatements(Number(o.id), won),
      // audit_log holds privileged actors only; the customer is recorded on the order event
      ...(ctx.actor.type === "customer"
        ? []
        : [orderAudit(ctx, input.orderPublicId, { from: "placed", to: "cancelled" }, won)]),
    ],
  })
  if (!cancelled) {
    const [live = []] = await ctx.platform.batch([
      sqlStatement(sql`SELECT 1 AS "ok" FROM "orders" WHERE "public_id" = ${input.orderPublicId}
        AND ${liveCaptureSql(ctx.now)}`),
    ])
    if (live[0]) throw new OrderError("CONFLICT", "a payment capture is in progress")
  }
  return cancelled
}
