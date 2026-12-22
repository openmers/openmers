import { sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import { enqueueWebhookStatements } from "../../apps/webhooks/enqueueWebhook"
import { auditStatement } from "../../audit"
// direct file import: orders/cancel imports the refund ledger (index-to-index cycle)
import { refreshDerivedState } from "../../orders/derived/refreshDerivedState"
import { enqueueStatement } from "../../outbox"
import { PaymentError } from "../types"
import { adminRefundInFlight, loadPayment, type RefundCtx, refundExists } from "./ledger"

export type RejectRefundInput = {
  methodId: number
  reference: string
  providerRefundId: string
  amount: number
  currency: string
}

/**
 * A refund the provider had accepted did not reach the customer (a closed card, days later): the
 * row becomes `failed`, its amount leaves the provider total and is refundable again. Everything
 * else that counts refunds reads `settled` rows only; `refund.failed` lets reports recount.
 *
 * Found by the provider's refund id; a refund made at the provider, or one whose call timed out,
 * was stored without it and is found by its amount. The id is written with the flip, so a repeated
 * event finds that row and does nothing. Access to digital goods stays revoked: the customer is
 * still owed the money, and the merchant pays it back another way.
 *
 * Returns the refund it found even when that one was already failed.
 *
 * shortcut: several dashboard refunds synced as one row match no single amount; the warning is
 * all that is left of them, until providers report the single refunds.
 */
export async function rejectRefund(
  ctx: RefundCtx,
  input: RejectRefundInput,
): Promise<{ applied: boolean; refundPublicId?: string }> {
  const pay = await loadPayment(
    ctx.platform,
    sql`p."payment_method_id" = ${input.methodId} AND p."provider_reference" = ${input.reference}`,
  )
  // another integration on the same provider account
  if (!pay || pay.currency !== input.currency) return { applied: false }
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "public_id", "amount", "state" FROM "refunds"
      WHERE "payment_id" = ${pay.id} AND ("provider_refund_id" = ${input.providerRefundId}
        OR ("provider_refund_id" IS NULL AND "source" <> 'manual' AND "state" = 'settled'
          AND "amount" = ${input.amount}))
      ORDER BY "provider_refund_id" IS NULL, "id" DESC LIMIT 1`),
  ])
  const row = rows[0]
  if (!row) {
    if (await adminRefundInFlight(ctx, pay.id)) {
      throw new PaymentError("REFUND_IN_FLIGHT", "admin refund in flight; retry later")
    }
    console.warn(`[payments.refund] rejected refund of ${pay.publicId} matches no stored refund`)
    return { applied: false }
  }
  const publicId = String(row.public_id)
  if (row.state !== "settled") return { applied: false, refundPublicId: publicId }

  const amount = Number(row.amount)
  const settled = refundExists(publicId, "settled")
  const payload = { refund: publicId, payment: pay.publicId, order: pay.orderPublicId }
  const topic = "refund.failed"
  const result = await ctx.platform.atomic([
    enqueueStatement(ctx.platform.db, { kind: "event", event: topic, payload }, ctx.now, settled),
    ...(await enqueueWebhookStatements(ctx.platform, {
      topic,
      payload,
      now: ctx.now,
      when: settled,
    })),
    auditStatement(
      ctx.platform.db,
      {
        actor: { type: "system" },
        action: "payments:refund_failed",
        entityType: "payment",
        entityPublicId: pay.publicId,
        after: { order: pay.orderPublicId, refund: publicId, amount },
      },
      ctx.now,
      settled,
    ),
    sqlStatement(sql`UPDATE "payments" SET "refunded_amount" = max(0, "refunded_amount" - ${amount}),
      "updated_at" = ${ctx.now} WHERE "id" = ${pay.id} AND ${settled}`),
    // last of the guarded writes: it flips the guard
    sqlStatement(sql`UPDATE "refunds" SET "state" = 'failed', "updated_at" = ${ctx.now},
      "provider_refund_id" = ${input.providerRefundId}
      WHERE "public_id" = ${publicId} AND "state" = 'settled'`),
    refreshDerivedState(pay.orderId, ctx.now),
  ])
  return { applied: affected(result, result.length - 2), refundPublicId: publicId }
}
