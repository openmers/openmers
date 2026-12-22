import { sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import { newPublicId } from "../../ids"
import { PaymentError } from "../types"
import { cumulativeDelta } from "./cumulativeDelta"
import {
  adminRefundInFlight,
  insertRefund,
  loadPayment,
  type RefundCtx,
  refundExists,
  refundTail,
} from "./ledger"
import { settleUnknown } from "./settleUnknown"

export type SyncRefundInput = {
  methodId: number
  reference: string
  /** Cumulative absolute provider refund total. */
  refundedAmount: number
  currency: string
  providerEventId: string
  providerRefundId?: string
}

/**
 * Provider refund sync (06 §5, 02-ticaret `refunds`): one `atomic()` writes a delta row and moves
 * `refunded_amount` to the reported absolute total. Every statement is bound to the pre-state
 * `refunded_amount = :previous` (read once); the payment update goes last. A duplicate event id
 * hits the `(payment_id, provider_event_id)` index and writes nothing. If a concurrent sync moved
 * the total in between, one more read decides (stale event becomes a no-op).
 *
 * While an admin refund is `pending` (provider call in flight, `createRefund` step 3 not yet run)
 * the event is refused as retryable: its cumulative total may already include that refund, and
 * step 3 adds the amount on top, so applying now would count it twice. The redelivery after step 3
 * is a no-op (own refund) or applies only the rest (a refund made elsewhere).
 *
 * A growth of exactly the amount of an `unknown` admin refund (its call timed out) is that refund:
 * it is settled instead of recorded a second time as a provider refund.
 */
export async function syncRefund(
  ctx: RefundCtx,
  input: SyncRefundInput,
): Promise<{ applied: boolean; refundPublicId?: string }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const pay = await loadPayment(
      ctx.platform,
      sql`p."payment_method_id" = ${input.methodId} AND p."provider_reference" = ${input.reference}`,
    )
    // event before the payment row: the provider retries (06 §5)
    if (!pay) throw new PaymentError("PAYMENT_NOT_FOUND", "no payment for this reference yet")
    if (pay.currency !== input.currency) {
      throw new PaymentError("AMOUNT_MISMATCH", "refund currency differs from the payment")
    }
    if (await adminRefundInFlight(ctx, pay.id)) {
      throw new PaymentError("REFUND_IN_FLIGHT", "admin refund in flight; retry later")
    }
    const d = cumulativeDelta(pay, input.refundedAmount)
    if (d.kind === "noop") return { applied: false }
    if (d.kind === "exceeds") throw new PaymentError("REFUND_EXCEEDS", "refunds exceed payment")
    const unknown = await unknownRefundOf(ctx, pay.id, d.delta)
    if (unknown) {
      if (await settleUnknown(ctx, pay, { publicId: unknown, amount: d.delta })) {
        return { applied: true, refundPublicId: unknown }
      }
      continue
    }

    const publicId = newPublicId("ref_")
    const pre = sql`EXISTS (SELECT 1 FROM "payments" WHERE "id" = ${pay.id}
      AND "refunded_amount" = ${pay.providerRefunded}
      AND ${d.providerRefunded} + "external_refunded_amount" <= "amount")`
    const mine = refundExists(publicId)
    const stmts = [
      insertRefund(
        ctx,
        pay,
        {
          publicId,
          amount: d.delta,
          state: "settled",
          source: "provider",
          providerEventId: input.providerEventId,
          providerRefundId: input.providerRefundId ?? null,
        },
        pre,
      ),
      ...(await refundTail(ctx, pay, publicId, mine, [
        sqlStatement(sql`UPDATE "payments" SET "refunded_amount" = ${d.providerRefunded},
          "updated_at" = ${ctx.now} WHERE "id" = ${pay.id}
          AND "refunded_amount" = ${pay.providerRefunded} AND ${mine}`),
      ])),
    ]
    const result = await ctx.platform.atomic(stmts)
    if (affected(result, 0)) {
      return { applied: true, refundPublicId: publicId }
    }
  }
  return { applied: false }
}

async function unknownRefundOf(ctx: RefundCtx, paymentId: number, amount: number) {
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "public_id" FROM "refunds" WHERE "payment_id" = ${paymentId}
      AND "state" = 'unknown' AND "amount" = ${amount} ORDER BY "id" LIMIT 1`),
  ])
  return rows[0] ? String(rows[0].public_id) : null
}
