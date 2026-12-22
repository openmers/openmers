import { sql } from "drizzle-orm"
import { affected, type Platform, sqlStatement } from "../../../platform"
import type { HandlerArgs, PaymentHandler } from "../port/paymentHandler"
import { IN_FLIGHT_MS, loadPayment, openAdminRefunds, type RefundCtx } from "./ledger"
import { settleUnknown } from "./settleUnknown"

export type UnknownRefund = {
  publicId: string
  paymentPublicId: string
  methodId: number
  amount: number
}

/** Admin refunds whose provider call timed out (`refunds_unknown_idx`), oldest first. */
export async function listUnknownRefunds(
  p: Pick<Platform, "batch">,
  limit = 50,
): Promise<UnknownRefund[]> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT r."public_id", p."public_id" AS "payment_public_id",
        p."payment_method_id", r."amount"
      FROM "refunds" r JOIN "payments" p ON p."id" = r."payment_id"
      WHERE r."state" = 'unknown' ORDER BY r."id" LIMIT ${limit}`),
  ])
  return rows.map((r) => ({
    publicId: String(r.public_id),
    paymentPublicId: String(r.payment_public_id),
    methodId: Number(r.payment_method_id),
    amount: Number(r.amount),
  }))
}

export type UnknownRefundResult = "settled" | "failed" | "unresolved"

/**
 * Resolves one `unknown` admin refund (06 §5) from the provider truth (`fetchStatus` → cumulative
 * `refundSync`): total grew by at least the amount → the refund happened (same writes as the
 * success path of `createRefund`); total unchanged → it did not (`failed`); anything else stays
 * `unknown` for an admin. Never calls `refund` again. When in doubt (a webhook moved the total,
 * another open admin refund could explain it) it stays `unresolved`.
 */
export async function resolveUnknownRefund(
  ctx: RefundCtx,
  input: { refund: UnknownRefund; handler: PaymentHandler; args: HandlerArgs },
): Promise<UnknownRefundResult> {
  const { refund, handler } = input
  const pay = await loadPayment(ctx.platform, sql`p."public_id" = ${refund.paymentPublicId}`)
  if (!pay?.reference || !handler.fetchStatus) return "unresolved"
  const truth = await handler.fetchStatus({ now: ctx.now }, pay.reference, input.args)
  // a payment nothing was refunded from reads as plainly `paid`
  const reported =
    truth.kind === "refundSync" ? truth.refundedAmount : truth.kind === "paid" ? 0 : null
  if (reported === null || !("currency" in truth) || truth.currency !== pay.currency) {
    return "unresolved"
  }
  if (reported === pay.providerRefunded) {
    // A timed-out call may still be running at the provider, and a provider row recorded after this
    // refund may be this refund itself: both stay open.
    const failed =
      sqlStatement(sql`UPDATE "refunds" SET "state" = 'failed', "updated_at" = ${ctx.now}
      WHERE "public_id" = ${refund.publicId} AND "state" = 'unknown'
      AND "created_at" <= ${ctx.now - IN_FLIGHT_MS}
      AND EXISTS (SELECT 1 FROM "payments" WHERE "id" = ${pay.id}
        AND "refunded_amount" = ${pay.providerRefunded})
      AND NOT EXISTS (SELECT 1 FROM "refunds" r WHERE r."payment_id" = ${pay.id}
        AND r."source" = 'provider' AND r."id" > "refunds"."id")`)
    return affected(await ctx.platform.atomic([failed]), 0) ? "failed" : "unresolved"
  }
  if (reported < pay.providerRefunded + refund.amount) return "unresolved"
  // The provider total must cover every open admin refund: one in flight could explain the growth.
  const covered = sql`"refunded_amount" + ${openAdminRefunds(sql`${pay.id}`)} <= ${reported}`
  return (await settleUnknown(ctx, pay, refund, covered)) ? "settled" : "unresolved"
}
