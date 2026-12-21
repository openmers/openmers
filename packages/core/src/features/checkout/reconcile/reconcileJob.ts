import { sql } from "drizzle-orm"
import { errorReason } from "../../../lib/errorReason"
import { sqlStatement } from "../../../platform"
// direct file imports: the payments index re-exports the webhook, which imports checkout
import type { RefundCtx } from "../../payments/refunds/ledger"
import {
  listUnknownRefunds,
  resolveUnknownRefund,
} from "../../payments/refunds/resolveUnknownRefund"
import type { PaymentRegistry } from "../../payments/registry/paymentMethods"
import { applyNormalized } from "../../payments/webhook/applyNormalized"
import { releaseReservation } from "../release/releaseReservation"
import { OPEN_RESERVATION_STATUSES } from "../types"

export type ReconcileInput = {
  payments: Pick<PaymentRegistry, "all">
  /** Only reservations open at least this long are asked about (default 15 min). */
  olderThanMs?: number
  limit?: number
}

export type ReconcileResult = { checked: number; changed: number; refunds: number }

/** Margin past the provider session's own expiry before a still-unpaid hold is let go. */
export const SESSION_GRACE_MS = 3_600_000

/**
 * Reconciliation (05-sepet §6, 06 §5): open reservations of methods with `fetchStatus` and
 * `unknown` refunds are re-read from the provider and fed into the normal settle / release /
 * refund paths, so the system converges even if a webhook never arrives. Reservations are looked
 * up by the provider session reference `createCheckout` returned (else their public id).
 * A hold is only let go when the provider reports a failure, or still reports it unpaid
 * `SESSION_GRACE_MS` after the session's reported expiry. A provider error keeps the hold.
 * Without a session expiry the reservation's own `expires_at` is used instead, and past it a
 * missing record or failed lookup also lets go (a later payment still settles a released hold).
 * Every checked row moves to the back of the queue (`updated_at`), so rows that never resolve
 * cannot fill the batch and starve the rest.
 */
export async function reconcileJob(
  ctx: RefundCtx,
  input: ReconcileInput,
): Promise<ReconcileResult> {
  const methods = input.payments.all().filter((m) => m.handler.fetchStatus)
  const byId = new Map(methods.map((m) => [m.id, m]))
  const result: ReconcileResult = { checked: 0, changed: 0, refunds: 0 }
  if (methods.length === 0) return result
  const statuses = sql.join(
    OPEN_RESERVATION_STATUSES.map((s) => sql`${s}`),
    sql`, `,
  )
  const ids = sql.join(
    methods.map((m) => sql`${m.id}`),
    sql`, `,
  )
  const [rows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "public_id", "payment_method_id",
        json_extract("snapshot", '$.providerSession.reference') AS "session_reference",
        json_extract("snapshot", '$.providerSession.expiresAt') AS "session_expires_at",
        "expires_at"
      FROM "checkout_reservations"
      WHERE "status" IN (${statuses}) AND "payment_method_id" IN (${ids})
        AND "created_at" <= ${ctx.now - (input.olderThanMs ?? 900_000)}
      ORDER BY "updated_at", "id" LIMIT ${input.limit ?? 50}`),
  ])
  for (const r of rows) {
    const method = byId.get(Number(r.payment_method_id))
    const publicId = String(r.public_id)
    if (!method?.handler.fetchStatus) continue
    result.checked++
    const reference = r.session_reference == null ? publicId : String(r.session_reference)
    // no session (none written, or no provider expiry): fall back to the hold's own expiry
    const noSession = r.session_expires_at == null
    const holdUntil = Number(noSession ? r.expires_at : r.session_expires_at) + SESSION_GRACE_MS
    const lapsed = ctx.now >= holdUntil
    try {
      const truth = await method.handler
        .fetchStatus({ now: ctx.now }, reference, method.args)
        .catch((error: unknown) => {
          // looked up by our own id, the provider may never have seen it: no record
          if (noSession && lapsed) return null
          throw error
        })
      if (truth?.kind === "refundSync") continue
      const unknown = truth === null || truth.reservationPublicId !== publicId
      if (unknown ? noSession && lapsed : truth.kind === "pending" && lapsed) {
        const released = await releaseReservation(ctx, {
          reservationPublicId: publicId,
          status: "expired",
        })
        if (released) result.changed++
        continue
      }
      if (unknown) continue
      const out = await applyNormalized(ctx, method, { ...truth, eventId: `reconcile:${publicId}` })
      if ((out.kind === "paid" && out.created) || ("changed" in out && out.changed)) {
        result.changed++
      }
    } catch (error) {
      // provider does not know it yet or is down: next run
      console.warn(`[checkout.reconcile] skipped reservation ${publicId}: ${errorReason(error)}`)
    } finally {
      await ctx.platform.atomic([
        sqlStatement(sql`UPDATE "checkout_reservations" SET "updated_at" = ${ctx.now}
          WHERE "public_id" = ${publicId} AND "status" IN (${statuses})`),
      ])
    }
  }
  for (const refund of await listUnknownRefunds(ctx.platform, input.limit ?? 50)) {
    const method = byId.get(refund.methodId)
    if (!method) continue
    try {
      const r = await resolveUnknownRefund(ctx, {
        refund,
        handler: method.handler,
        args: method.args,
      })
      if (r !== "unresolved") result.refunds++
    } catch (error) {
      // unresolved: stays `unknown` for the next run or an admin
      console.warn(
        `[checkout.reconcile] refund ${refund.publicId} unresolved: ${errorReason(error)}`,
      )
    }
  }
  return result
}
