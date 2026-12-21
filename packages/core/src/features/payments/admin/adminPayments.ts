import { type SQL, sql } from "drizzle-orm"
import type { CtxActor } from "../../../ctx"
import { affected, sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../customers/account/auditActor"
// direct file import: orders' index exports the cancel flow, which imports refunds
import { refreshDerivedState } from "../../orders/derived/refreshDerivedState"
import { createRefund, type RefundOutcome } from "../refunds/createRefund"
import {
  assertAmount,
  type LoadedPayment,
  loadPayment,
  type RefundAudit,
  type RefundCtx,
} from "../refunds/ledger"
import { markManualRefund } from "../refunds/markManualRefund"
import type { PaymentMethod } from "../registry/paymentMethods"
import { PaymentError } from "../types"

export type AdminPaymentCtx = RefundCtx & { actor: CtxActor; requestId: string; channelId: number }

type MethodOf = (methodId: number) => Pick<PaymentMethod, "handler" | "args"> | undefined

async function channelPayment(ctx: AdminPaymentCtx, publicId: string): Promise<LoadedPayment> {
  const pay = await loadPayment(
    ctx.platform,
    // `where` must only use alias `p` (the tax-line query has no `o`)
    sql`p."public_id" = ${publicId} AND EXISTS (SELECT 1 FROM "orders" c
      WHERE c."id" = p."order_id" AND c."channel_id" = ${ctx.channelId})`,
  )
  if (!pay) throw new PaymentError("NOT_FOUND", "payment not found")
  return pay
}

function audit(
  ctx: AdminPaymentCtx,
  pay: LoadedPayment,
  action: string,
  after: object,
  when?: SQL,
) {
  return auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action,
      entityType: "payment",
      entityPublicId: pay.publicId,
      channelId: ctx.channelId,
      after: { order: pay.orderPublicId, ...after },
      requestId: ctx.requestId,
    },
    ctx.now,
    when,
  )
}

/**
 * Admin refund (06 §5): through the provider when the handler can refund (`createRefund`: the
 * cap is a database condition), otherwise recorded as a manual refund. Audited with the final write.
 */
export async function refundPayment(
  ctx: AdminPaymentCtx,
  input: {
    paymentPublicId: string
    amount: number
    idempotencyKey: string
    reason?: string
    methodOf: MethodOf
  },
): Promise<RefundOutcome> {
  assertAmount(input.amount)
  const pay = await channelPayment(ctx, input.paymentPublicId)
  const method = input.methodOf(pay.methodId)
  const base = {
    paymentPublicId: pay.publicId,
    amount: input.amount,
    reason: input.reason,
    idempotencyKey: input.idempotencyKey,
    // in the refund's final atomic, guarded: a replay or crash cannot add or lose the row
    audit: ((o, guard) =>
      audit(
        ctx,
        pay,
        "payments:refund",
        { refund: o.refundPublicId, amount: input.amount, state: o.state },
        guard,
      )) satisfies RefundAudit,
  }
  return method?.handler.refund
    ? await createRefund(ctx, { ...base, handler: method.handler, args: method.args })
    : { ...(await markManualRefund(ctx, base)), state: "settled" }
}

/** Lease duration of an in-flight capture; a dead process's claim expires after this. */
export const CAPTURE_CLAIM_MS = 60_000

/**
 * Captures an authorized payment through the handler. The payment is claimed atomically first
 * (`capture_claimed_at` lease on the authorized row of a non-cancelled order), `authorized → settled`
 * (amount set to the captured amount) + cached order payment status + audit follow in one
 * `atomic()`; a refused call or provider error releases the claim so the capture can be retried.
 */
export async function capturePayment(
  ctx: AdminPaymentCtx,
  input: { paymentPublicId: string; amount?: number; methodOf: MethodOf },
): Promise<{ state: "settled" }> {
  const pay = await channelPayment(ctx, input.paymentPublicId)
  const amount = input.amount ?? pay.amount
  assertAmount(amount)
  if (amount > pay.amount) throw new PaymentError("INVALID_INPUT", "capture exceeds authorization")
  if (pay.state !== "authorized") throw new PaymentError("INVALID_INPUT", "payment not authorized")
  const method = input.methodOf(pay.methodId)
  if (!method?.handler.capture) throw new PaymentError("NOT_SUPPORTED", "handler cannot capture")
  const fresh = sql`("capture_claimed_at" IS NULL OR "capture_claimed_at" <= ${ctx.now - CAPTURE_CLAIM_MS})`
  const claim = await ctx.platform.atomic([
    sqlStatement(sql`UPDATE "payments" SET "capture_claimed_at" = ${ctx.now}, "updated_at" = ${ctx.now}
      WHERE "id" = ${pay.id} AND "state" = 'authorized' AND ${fresh}
        AND EXISTS (SELECT 1 FROM "orders" o WHERE o."id" = "order_id" AND o."state" <> 'cancelled')`),
  ])
  if (!affected(claim, 0)) {
    const why = sql`SELECT CASE WHEN o."state" = 'cancelled' THEN 'order is cancelled'
      WHEN p."state" <> 'authorized' THEN 'payment not authorized' ELSE 'capture already in progress' END AS "reason"
      FROM "payments" p JOIN "orders" o ON o."id" = p."order_id" WHERE p."id" = ${pay.id}`
    const [rows = []] = await ctx.platform.batch([sqlStatement(why)])
    throw new PaymentError("INVALID_INPUT", String(rows[0]?.reason ?? "payment not authorized"))
  }
  const release = () =>
    ctx.platform.atomic([
      sqlStatement(sql`UPDATE "payments" SET "capture_claimed_at" = NULL, "updated_at" = ${ctx.now}
        WHERE "id" = ${pay.id} AND "state" = 'authorized' AND "capture_claimed_at" = ${ctx.now}`),
    ])
  const ref = { publicId: pay.publicId, reference: pay.reference, amount, currency: pay.currency }
  let result: Awaited<ReturnType<NonNullable<typeof method.handler.capture>>>
  try {
    // deterministic: a re-claim after an expired lease sends the same key, so the provider dedupes
    const idempotencyKey = `capture:${pay.publicId}:${amount}`
    result = await method.handler.capture({ now: ctx.now }, ref, amount, method.args, {
      idempotencyKey,
    })
  } catch (error) {
    await release()
    throw error
  }
  if (!result.ok) {
    await release()
    throw new PaymentError("NOT_SUPPORTED", "provider declined the capture")
  }
  // our lease must still hold: a holder whose claim expired and was re-claimed cannot flip the row
  const ours = sql`"id" = ${pay.id} AND "state" = 'authorized' AND "capture_claimed_at" = ${ctx.now}`
  // audit only when this call moved the state; the flipping update goes after it
  const stmts = [
    audit(
      ctx,
      pay,
      "payments:capture",
      { amount },
      sql`EXISTS (SELECT 1 FROM "payments" WHERE ${ours})`,
    ),
    sqlStatement(sql`UPDATE "payments" SET "state" = 'settled', "amount" = ${amount},
      "capture_claimed_at" = NULL, "updated_at" = ${ctx.now} WHERE ${ours}`),
    refreshDerivedState(pay.orderId, ctx.now),
  ]
  if (!affected(await ctx.platform.atomic(stmts), 1)) {
    throw new PaymentError("INVALID_INPUT", "payment not authorized")
  }
  return { state: "settled" }
}
