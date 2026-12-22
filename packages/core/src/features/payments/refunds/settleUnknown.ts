import { type SQL, sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import { type LoadedPayment, type RefundCtx, refundExists, refundTail } from "./ledger"

/**
 * Settles one `unknown` admin refund (same writes as the success path of `createRefund`). Bound to
 * the provider total in `pay`: if a webhook moved it since the read, nothing is written.
 */
export async function settleUnknown(
  ctx: RefundCtx,
  pay: LoadedPayment,
  refund: { publicId: string; amount: number },
  extra: SQL = sql`TRUE`,
): Promise<boolean> {
  const total = sql`EXISTS (SELECT 1 FROM "payments" WHERE "id" = ${pay.id}
    AND "refunded_amount" = ${pay.providerRefunded} AND ${extra})`
  // state flips first (same guard); the payment update then needs "this refund is now settled"
  const result = await ctx.platform.atomic(
    await refundTail(
      ctx,
      pay,
      refund.publicId,
      sql`${refundExists(refund.publicId, "unknown")} AND ${total}`,
      [
        sqlStatement(sql`UPDATE "refunds" SET "state" = 'settled', "updated_at" = ${ctx.now}
          WHERE "public_id" = ${refund.publicId} AND "state" = 'unknown' AND ${total}`),
        sqlStatement(sql`UPDATE "payments" SET "refunded_amount" = "refunded_amount" + ${refund.amount},
          "updated_at" = ${ctx.now} WHERE "id" = ${pay.id}
          AND "refunded_amount" = ${pay.providerRefunded}
          AND ${refundExists(refund.publicId, "settled")}`),
      ],
    ),
  )
  return affected(result, result.length - 2)
}
