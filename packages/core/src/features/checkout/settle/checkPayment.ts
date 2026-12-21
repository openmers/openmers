import { sql } from "drizzle-orm"
import { auditStatement } from "../../audit"
import { releaseReservation } from "../release/releaseReservation"
import { CheckoutError } from "../types"
import type { SettleCtx, SettleInput, SettlePayment } from "./settle"
import type { SettleSnapshot } from "./snapshot"
import { dueAfterCredit } from "./storeCredit"

/** Audit action of a refused event of another method than the reservation's. */
export const METHOD_MISMATCH_ACTION = "payment:method_mismatch"
const ACTION = METHOD_MISMATCH_ACTION

/**
 * Refuses a payment that does not match the reservation before any order is written. A capture
 * reported by another method than the reservation's is refused for every caller (webhook, return
 * page, reconcile, admin): a signed event of one provider must not settle another method's
 * checkout. That capture may still be real money, so it is audited once per (reservation,
 * method, reference) for a human to refund or reconcile; the webhook answers a final 409. A capture
 * of another amount or currency is audited the same way with reason "amount".
 */
export async function checkPayment(
  ctx: SettleCtx,
  res: { methodId: number; channelId: number; snapshot: SettleSnapshot },
  input: SettleInput,
): Promise<void> {
  const pay = input.payment
  if (!pay) return
  // an omitted methodId means the reservation's own method (manual confirm, seed)
  if (pay.methodId !== undefined && pay.methodId !== res.methodId) {
    const after = {
      method: pay.methodId,
      reservationMethod: res.methodId,
      reference: pay.reference,
      amount: pay.amount,
      currency: pay.currency,
      state: pay.state,
    }
    await auditMethodMismatch(ctx, input.reservationPublicId, res.channelId, after)
    throw new CheckoutError("PAYMENT_MISMATCH", "payment method does not match the reservation")
  }
  const snap = res.snapshot
  const due = dueAfterCredit(snap)
  if (pay.amount !== due || pay.currency !== snap.currency) {
    // a capture of the wrong amount may still be real money: audit it for a human like a mismatch
    await auditMethodMismatch(ctx, input.reservationPublicId, res.channelId, {
      method: res.methodId,
      reservationMethod: res.methodId,
      reference: pay.reference,
      amount: pay.amount,
      currency: pay.currency,
      expectedAmount: due,
      expectedCurrency: snap.currency,
      state: pay.state,
      reason: "amount",
    })
    throw new CheckoutError("PAYMENT_MISMATCH", "payment does not match the reservation")
  }
}

/**
 * The applied store credit is gone but the rest was already paid: no order can be placed, so the
 * capture is refused like a method mismatch (audited once, listed for a human to refund) and the
 * hold is let go so reconciliation stops retrying it. A late (already released) reservation only
 * gets the audit.
 */
export async function refuseCreditShortfall(
  ctx: SettleCtx,
  reservationPublicId: string,
  res: { methodId: number; channelId: number },
  pay: SettlePayment,
): Promise<never> {
  const method = pay.methodId ?? res.methodId
  await auditMethodMismatch(ctx, reservationPublicId, res.channelId, {
    method,
    reservationMethod: res.methodId,
    reference: pay.reference,
    amount: pay.amount,
    currency: pay.currency,
    state: pay.state,
    reason: "store_credit",
  })
  await releaseReservation(ctx, { reservationPublicId, status: "failed" })
  throw new CheckoutError("PAYMENT_MISMATCH", "store credit no longer covers the reservation")
}

/**
 * Audits an event of another method than the reservation's, once per (reservation, method,
 * reference, event kind); `event` is unset for captures.
 */
export async function auditMethodMismatch(
  ctx: SettleCtx,
  reservationPublicId: string,
  channelId: number,
  after: { method: number; reference?: string | null; event?: string } & Record<string, unknown>,
): Promise<void> {
  const unrecorded = sql`NOT EXISTS (SELECT 1 FROM "audit_log" WHERE "action" = ${ACTION}
    AND "entity_public_id" = ${reservationPublicId}
    AND json_extract("after", '$.method') = ${after.method}
    AND json_extract("after", '$.reference') IS ${after.reference ?? null}
    AND json_extract("after", '$.event') IS ${after.event ?? null})`
  await ctx.platform.atomic([
    auditStatement(
      ctx.platform.db,
      {
        actor: { type: "system" },
        action: ACTION,
        entityType: "checkout_reservation",
        entityPublicId: reservationPublicId,
        channelId,
        after,
      },
      ctx.now,
      unrecorded,
    ),
  ])
}
