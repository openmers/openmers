import { payments } from "@openmers/db"
import { sql } from "drizzle-orm"
import { affected, guardedInsertStatement, type Platform, sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../customers/account/auditActor"
import { encodeCrockford, newPublicId, PUBLIC_ID_BODY_LENGTH } from "../../ids"
// direct file import: orders' index exports the cancel flow, which imports refunds
import { refreshDerivedState } from "../../orders/derived/refreshDerivedState"
import { ORDER_CREDIT_RESTORE_REASONS, restoreOrderCredit } from "../../storeCredit"
import { assertAmount } from "../refunds/ledger"
import type { PaymentMethod } from "../registry/paymentMethods"
import { PaymentError } from "../types"
import type { AdminPaymentCtx } from "./adminPayments"

type MethodOf = (methodId: number) => Pick<PaymentMethod, "handler"> | undefined

export type OrderMoney = {
  /** Unpaid rest an admin may record as received by hand; `null` when that does not apply. */
  payableByHand: number | null
  /** Store credit the order spent and how much of it went back; `null` when it spent none. */
  storeCredit: { used: number; returned: number } | null
  /** Refunds that did not reach the customer (`failed`) or whose call got no answer (`unknown`). */
  failedRefunds: { id: string; amount: number; state: "failed" | "unknown"; createdAt: number }[]
}

const [cancelled, refunded] = ORDER_CREDIT_RESTORE_REASONS

/** Settled money of the order aliased `o`; refunds do not reopen the debt. */
const settledSql = sql`coalesce((SELECT sum(p."amount") FROM "payments" p
  WHERE p."order_id" = o."id" AND p."state" = 'settled'), 0)`
const openSql = sql`(o."state" <> 'cancelled' AND NOT EXISTS (SELECT 1 FROM "payments" p
  WHERE p."order_id" = o."id" AND p."state" = 'authorized'))`

async function load(platform: Pick<Platform, "batch">, orderPublicId: string, methodOf: MethodOf) {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT o."id", o."channel_id", o."currency", r."payment_method_id",
        o."total_gross" - ${settledSql} AS "due", ${openSql} AS "open",
        (SELECT coalesce(sum(-e."amount"), 0) FROM "store_credit_entries" e
          WHERE e."order_id" = o."id" AND e."amount" < 0) AS "used",
        (SELECT coalesce(sum(e."amount"), 0) FROM "store_credit_entries" e
          WHERE e."order_id" = o."id" AND e."reason" IN (${cancelled}, ${refunded})) AS "returned"
      FROM "orders" o JOIN "checkout_reservations" r ON r."id" = o."reservation_id"
      WHERE o."public_id" = ${orderPublicId}`),
  ])
  const row = rows[0]
  if (!row) throw new PaymentError("NOT_FOUND", "order not found")
  const methodId = Number(row.payment_method_id)
  return {
    id: Number(row.id),
    channelId: Number(row.channel_id),
    currency: String(row.currency),
    methodId,
    due: Number(row.due),
    open: Number(row.open) === 1,
    manual: methodOf(methodId)?.handler.kind === "manual",
    used: Number(row.used),
    returned: Number(row.returned),
  }
}

/** What the order page offers besides capture and refund: recording cash and returning credit. */
export async function orderMoney(
  platform: Pick<Platform, "batch">,
  input: { orderPublicId: string; methodOf: MethodOf },
): Promise<OrderMoney> {
  const o = await load(platform, input.orderPublicId, input.methodOf)
  const [refunds = []] = await platform.batch([
    sqlStatement(sql`SELECT "public_id", "amount", "state", "created_at" FROM "refunds"
      WHERE "order_id" = ${o.id} AND "state" IN ('failed', 'unknown') ORDER BY "id"`),
  ])
  return {
    payableByHand: o.manual && o.open && o.due > 0 ? o.due : null,
    storeCredit: o.used > 0 ? { used: o.used, returned: o.returned } : null,
    failedRefunds: refunds.map((r) => ({
      id: String(r.public_id),
      amount: Number(r.amount),
      state: r.state === "failed" ? "failed" : "unknown",
      createdAt: Number(r.created_at),
    })),
  }
}

/**
 * Admin records the unpaid rest of an order as received (cash collected at delivery, a paid
 * invoice): one `settled` payment of the order's own manual method. A provider's money is never
 * recorded by hand, it comes with its event. The amount is re-checked in the insert, so of two
 * clicks only one writes and the other reads as a conflict.
 */
export async function markOrderPaid(
  ctx: AdminPaymentCtx,
  input: { orderPublicId: string; methodOf: MethodOf },
): Promise<{ paymentPublicId: string; amount: number }> {
  const o = await load(ctx.platform, input.orderPublicId, input.methodOf)
  if (o.channelId !== ctx.channelId) throw new PaymentError("NOT_FOUND", "order not found")
  if (!o.manual) {
    throw new PaymentError("NOT_SUPPORTED", "the payment provider reports this order's payments")
  }
  if (!o.open) {
    throw new PaymentError("CONFLICT", "order is cancelled or has an authorized payment to capture")
  }
  if (o.due <= 0) throw new PaymentError("CONFLICT", "order is already paid")
  const publicId = newPublicId("pay_")
  const mine = sql`EXISTS (SELECT 1 FROM "payments" WHERE "public_id" = ${publicId})`
  const result = await ctx.platform.atomic([
    guardedInsertStatement(
      payments,
      {
        publicId,
        orderId: o.id,
        paymentMethodId: o.methodId,
        amount: o.due,
        currency: o.currency,
        state: "settled",
        providerReference: null,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      },
      sql`EXISTS (SELECT 1 FROM "orders" o WHERE o."id" = ${o.id} AND ${openSql}
        AND o."total_gross" - ${settledSql} = ${o.due})`,
    ),
    auditStatement(
      ctx.platform.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "payments:mark_paid",
        entityType: "payment",
        entityPublicId: publicId,
        channelId: ctx.channelId,
        after: { order: input.orderPublicId, amount: o.due },
        requestId: ctx.requestId,
      },
      ctx.now,
      mine,
    ),
    refreshDerivedState(o.id, ctx.now),
  ])
  if (!affected(result, 0)) throw new PaymentError("CONFLICT", "order payments changed, try again")
  return { paymentPublicId: publicId, amount: o.due }
}

/** The ledger entry id is derived from the key, so a repeated click finds its own entry. */
async function creditRefundId(orderPublicId: string, key: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${orderPublicId}:${key}`)
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  return `ref_${encodeCrockford(digest.slice(0, PUBLIC_ID_BODY_LENGTH))}`
}

/**
 * Admin returns part of the store credit an order spent to the customer's balance. Payments are
 * refunded on their own, so money and credit each go back to where they came from.
 */
export async function refundOrderCredit(
  ctx: AdminPaymentCtx,
  input: { orderPublicId: string; amount: number; idempotencyKey: string },
): Promise<{ returned: number }> {
  assertAmount(input.amount)
  const o = await load(ctx.platform, input.orderPublicId, () => undefined)
  if (o.channelId !== ctx.channelId) throw new PaymentError("NOT_FOUND", "order not found")
  const refundPublicId = await creditRefundId(input.orderPublicId, input.idempotencyKey)
  const entry = `scr_${refundPublicId.slice("ref_".length)}`
  const [prior = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT "amount" FROM "store_credit_entries" WHERE "public_id" = ${entry}`),
  ])
  if (prior[0]) {
    if (Number(prior[0].amount) === input.amount) return { returned: input.amount }
    throw new PaymentError("CONFLICT", "idempotency key already used for a different refund")
  }
  if (input.amount > o.used - o.returned) {
    throw new PaymentError("REFUND_EXCEEDS", "refund exceeds the store credit spent on the order")
  }
  const { restored } = await restoreOrderCredit(ctx.platform, {
    orderId: o.id,
    reason: refunded,
    cap: input.amount,
    refundPublicId,
    now: ctx.now,
    actor: ctx.actor,
    requestId: ctx.requestId,
  })
  if (restored === 0) throw new PaymentError("CONFLICT", "store credit changed, try again")
  return { returned: restored }
}
