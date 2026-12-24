import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { PaymentError } from "../types"
import { openAdminRefunds } from "./ledger"

export type Line = { orderLineId: number; quantity: number }

type RefundPayment = {
  publicId: string
  methodId: number
  /** What the payment can still refund after settled, external and open admin refunds. */
  remaining: number
  /** Amount already refunded for this return's key; `null` when it was never used. */
  prior: number | null
}

export type RefundBase = {
  /** Remaining due after the per-line gross, shipping and this return's earlier refunds. */
  due: number
  payments: RefundPayment[]
}

type RefundStep = { paymentPublicId: string; methodId: number; amount: number }

type Coverage = {
  /** Due still owed once refund-capable payments take their share (manual remainder). */
  due: number
  refunds: RefundStep[]
  manual: ManualRefundDue | null
  /** Due no open payment can take (store credit paid for it): restored as store credit. */
  credit: number
}

export type ManualRefundDue = { paymentPublicId: string; amount: number }

/**
 * Shared money rule for a return: per-line gross (`unit_price_gross`, after line and allocated
 * order discounts), plus the order's `shipping_total` for a withdrawal that completes the order,
 * minus what the return keeps by the shop's rules and the refunds already recorded under `return:<ret>:<payment>`. `shipping` is decided by the
 * caller (the job trusts its payload; the read recomputes it from the received returns).
 */
export async function loadRefundBase(
  platform: Pick<Platform, "batch">,
  input: {
    orderPublicId: string
    returnPublicId: string
    lines: readonly Line[]
    shipping: boolean
  },
): Promise<RefundBase> {
  const prefix = `return:${input.returnPublicId}:`
  const [orderLines = [], payments = [], orders = []] = await platform.batch([
    sqlStatement(sql`SELECT l."id", l."unit_price_gross" FROM "order_lines" l
      JOIN "orders" o ON o."id" = l."order_id" WHERE o."public_id" = ${input.orderPublicId}`),
    // remaining mirrors createRefund's cap (open admin refunds count as taken)
    sqlStatement(sql`SELECT p."public_id", p."payment_method_id",
        p."amount" - p."refunded_amount" - p."external_refunded_amount"
          - ${openAdminRefunds(sql`p."id"`)} AS "remaining",
        (SELECT CASE WHEN r."state" = 'failed' THEN 0 ELSE r."amount" END FROM "refunds" r
          WHERE r."idempotency_key" = ${prefix} || p."public_id") AS "prior"
      FROM "payments" p JOIN "orders" o ON o."id" = p."order_id"
      WHERE o."public_id" = ${input.orderPublicId} AND p."state" = 'settled' ORDER BY p."id"`),
    sqlStatement(sql`SELECT o."shipping_total", r."restocking_percent", r."return_shipping_fee"
      FROM "orders" o LEFT JOIN "returns" r ON r."public_id" = ${input.returnPublicId}
      WHERE o."public_id" = ${input.orderPublicId}`),
  ])
  const gross = new Map(orderLines.map((l) => [Number(l.id), Number(l.unit_price_gross)]))
  let due = input.shipping ? Number(orders[0]?.shipping_total ?? 0) : 0
  for (const line of input.lines) {
    const unit = gross.get(line.orderLineId)
    if (unit === undefined) throw new PaymentError("NOT_FOUND", "return line not in order")
    due += unit * line.quantity
  }
  const kept =
    Math.round((due * Number(orders[0]?.restocking_percent ?? 0)) / 100) +
    Number(orders[0]?.return_shipping_fee ?? 0)
  due = Math.max(0, due - kept)
  const rows = payments.map((p) => ({
    publicId: String(p.public_id),
    methodId: Number(p.payment_method_id),
    remaining: Number(p.remaining),
    prior: p.prior == null ? null : Number(p.prior),
  }))
  for (const p of rows) if (p.prior != null) due -= p.prior
  return { due, payments: rows }
}

/**
 * Splits the due between the refund-capable settled payments the job takes (in payment order,
 * skipping any that already refunded under this key) and the first manual payment that can still
 * take the rest. A failed refund frees its share again.
 */
export function planCoverage(base: RefundBase, canRefund: (methodId: number) => boolean): Coverage {
  let due = base.due
  const refunds: RefundStep[] = []
  for (const p of base.payments) {
    if (due <= 0) break
    if (p.prior != null) continue
    const amount = Math.min(due, p.remaining)
    if (amount <= 0 || !canRefund(p.methodId)) continue
    refunds.push({ paymentPublicId: p.publicId, methodId: p.methodId, amount })
    due -= amount
  }
  let manual: ManualRefundDue | null = null
  if (due > 0) {
    for (const p of base.payments) {
      if (p.prior != null || canRefund(p.methodId) || p.remaining <= 0) continue
      manual = { paymentPublicId: p.publicId, amount: Math.min(due, p.remaining) }
      break
    }
  }
  // card first: only value beyond what the payments can still refund goes back as credit; a
  // failed or manual refund leaves the payment's remaining refundable, so it counts too
  const open = base.payments.reduce((sum, p) => sum + Math.max(0, p.remaining), 0)
  return { due, refunds, manual, credit: Math.max(0, base.due - open) }
}
