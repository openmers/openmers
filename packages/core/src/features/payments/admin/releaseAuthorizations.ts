import { sql } from "drizzle-orm"
import { sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../customers/account/auditActor"
// direct file import: orders' index exports the cancel flow, which imports this
import { refreshDerivedState } from "../../orders/derived/refreshDerivedState"
import type { PaymentMethod } from "../registry/paymentMethods"
import type { AdminPaymentCtx } from "./adminPayments"

export type ReleaseFailure = { paymentPublicId: string; error: string }

/**
 * Gives the uncaptured amounts of a cancelled order back to the card. A capture cannot start on a
 * cancelled order, so no lease is needed. A payment that could not be released stays `authorized`
 * and is reported; the next cancel call tries it again.
 */
export async function releaseAuthorizations(
  ctx: AdminPaymentCtx,
  order: { id: number; publicId: string },
  methodOf: (methodId: number) => Pick<PaymentMethod, "handler" | "args"> | undefined,
): Promise<{ released: string[]; failed: ReleaseFailure[] }> {
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "public_id", "payment_method_id", "provider_reference", "amount",
        "currency" FROM "payments"
      WHERE "order_id" = ${order.id} AND "state" = 'authorized' ORDER BY "id"`),
  ])
  const released: string[] = []
  const failed: ReleaseFailure[] = []
  for (const row of rows) {
    const publicId = String(row.public_id)
    try {
      const method = methodOf(Number(row.payment_method_id))
      if (!method?.handler.release) throw new Error("release it at the payment provider")
      const result = await method.handler.release(
        { now: ctx.now },
        {
          publicId,
          reference: row.provider_reference == null ? null : String(row.provider_reference),
          amount: Number(row.amount),
          currency: String(row.currency),
        },
        method.args,
        { idempotencyKey: `release:${publicId}` },
      )
      if (!result.ok) throw new Error(result.reason)
      const mine = sql`"public_id" = ${publicId} AND "state" = 'authorized'`
      await ctx.platform.atomic([
        auditStatement(
          ctx.platform.db,
          {
            actor: auditActorOf(ctx.actor),
            action: "payments:release",
            entityType: "payment",
            entityPublicId: publicId,
            channelId: ctx.channelId,
            after: { order: order.publicId, amount: Number(row.amount) },
            requestId: ctx.requestId,
          },
          ctx.now,
          sql`EXISTS (SELECT 1 FROM "payments" WHERE ${mine})`,
        ),
        sqlStatement(sql`UPDATE "payments" SET "state" = 'cancelled', "updated_at" = ${ctx.now}
          WHERE ${mine}`),
        refreshDerivedState(order.id, ctx.now),
      ])
      released.push(publicId)
    } catch (error) {
      failed.push({
        paymentPublicId: publicId,
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return { released, failed }
}
