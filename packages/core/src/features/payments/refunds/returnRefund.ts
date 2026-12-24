import { sql } from "drizzle-orm"
import type { JobContext, JobHandler } from "../../../jobs/types"
import { parseJsonOr } from "../../../lib/json"
import { type Platform, sqlStatement } from "../../../platform"
import { restoreOrderCredit } from "../../storeCredit"
import type { PaymentMethod, PaymentRegistry } from "../registry/paymentMethods"
import { PaymentError } from "../types"
import { createRefund } from "./createRefund"
import { auditReturnRefund } from "./returnRefundAudit"
import { type Line, loadRefundBase, type ManualRefundDue, planCoverage } from "./returnRefundPlan"

export type { ManualRefundDue } from "./returnRefundPlan"

/** `returns.lines` stores internal line ids as `order_line_id`; tolerate a parsed array too. */
export function storedLines(value: unknown): Line[] {
  const raw = typeof value === "string" ? parseJsonOr(value, null) : value
  if (!Array.isArray(raw)) return []
  return raw.flatMap((entry) => {
    const orderLineId = Number((entry as { order_line_id?: unknown }).order_line_id)
    const quantity = Number((entry as { quantity?: unknown }).quantity)
    return Number.isSafeInteger(orderLineId) && Number.isSafeInteger(quantity)
      ? [{ orderLineId, quantity }]
      : []
  })
}

type Parsed = { ret: string; order: string; lines: Line[]; shipping: boolean }

function parse(payload: Record<string, unknown>): Parsed {
  const { return: ret, order, lines, kind, completesOrder } = payload
  const valid =
    typeof ret === "string" &&
    typeof order === "string" &&
    Array.isArray(lines) &&
    lines.every(
      (l) =>
        Number.isSafeInteger(l?.orderLineId) && Number.isSafeInteger(l?.quantity) && l.quantity > 0,
    )
  if (!valid) throw new PaymentError("INVALID_INPUT", "invalid return refund payload")
  // older payloads lack kind/completesOrder: no shipping
  const shipping = kind === "withdrawal" && completesOrder === true
  return { ret, order, lines: lines as Line[], shipping }
}

type MethodLookup = (methodId: number) => Pick<PaymentMethod, "handler"> | undefined

/**
 * `return.refund_requested` consumer: refunds the gross paid for the returned quantities
 * (`unit_price_gross` is the per-unit line gross after line and allocated order discounts) from
 * the order's settled payments. A withdrawal that completes the order also refunds the order's
 * `shipping_total` (gross), as distance-selling law refunds the delivery cost; only the
 * completing return carries that flag, so shipping goes back once per order. Keyed `return:<ret>:<payment>`, so a
 * redelivery finds the earlier refund (createRefund returns it) and only an unrefunded rest is
 * started; a `failed` refund frees its share for another payment, never for a second attempt on
 * the same one. Payments without a provider refund are left to the admin (manual refund). Card
 * first: only the part no payment can still refund goes back as store credit (up to what was spent).
 */
export function createReturnRefundHandler(
  methods: (ctx: JobContext) => Promise<Pick<PaymentRegistry, "all">>,
): JobHandler {
  return async (job, ctx) => {
    const { ret, order, lines, shipping } = parse(job.payload)
    const base = await loadRefundBase(ctx.platform, {
      orderPublicId: order,
      returnPublicId: ret,
      lines,
      shipping,
    })
    if (base.due <= 0) return
    const [channelRows = []] = await ctx.platform.batch([
      sqlStatement(sql`SELECT "id", "channel_id" FROM "orders" WHERE "public_id" = ${order}`),
    ])
    const channelId = channelRows[0] ? Number(channelRows[0].channel_id) : null
    const registry = await methods(ctx)
    const all = registry.all()
    const methodOf = (id: number) => all.find((m) => m.id === id)
    const plan = planCoverage(base, (id) => Boolean(methodOf(id)?.handler.refund))
    // Credit is decided on the first pass only, before any refund under this return's key: a
    // redelivery finds a prior (or the entry, whose id derives from the return id) and adds nothing,
    // even when refunds outside this return moved the payments' remaining in between.
    const firstPass = base.payments.every((p) => p.prior == null)
    if (firstPass && plan.credit > 0 && channelRows[0]) {
      await restoreOrderCredit(ctx.platform, {
        orderId: Number(channelRows[0].id),
        reason: "Order refunded",
        refundPublicId: ret,
        cap: plan.credit,
        now: ctx.now,
      })
    }
    for (const step of plan.refunds) {
      const method = methodOf(step.methodId)
      if (!method?.handler.refund) continue
      const outcome = await createRefund(ctx, {
        paymentPublicId: step.paymentPublicId,
        amount: step.amount,
        idempotencyKey: `return:${ret}:${step.paymentPublicId}`,
        reason: "return received",
        returnPublicId: ret,
        handler: method.handler,
        args: method.args,
      })
      await auditReturnRefund(ctx, { channelId, order, ret, step, outcome })
    }
  }
}

/**
 * What an admin still has to pay back by hand for a received return: the first settled payment
 * whose method cannot refund through the provider, capped by its remaining amount. `null` when
 * the return is not received, its goods are replaced, nothing is owed, or a refund-capable payment covers it.
 */
export async function manualRefundDue(
  platform: Pick<Platform, "batch">,
  input: {
    returnPublicId: string
    methodOf: MethodLookup
  },
): Promise<ManualRefundDue | null> {
  const [retRows = [], received = [], orderLines = []] = await platform.batch([
    sqlStatement(sql`SELECT r."id", r."state", r."kind", r."lines", r."updated_at",
        EXISTS (SELECT 1 FROM "draft_orders" d WHERE d."return_id" = r."id") AS "replaced",
        o."public_id" AS "order_public_id"
      FROM "returns" r JOIN "orders" o ON o."id" = r."order_id"
      WHERE r."public_id" = ${input.returnPublicId}`),
    sqlStatement(sql`SELECT r."id", r."lines", r."updated_at" FROM "returns" r
      JOIN "returns" cur ON cur."order_id" = r."order_id"
      WHERE cur."public_id" = ${input.returnPublicId} AND r."state" = 'received'`),
    sqlStatement(sql`SELECT l."id", l."quantity" FROM "order_lines" l
      JOIN "returns" r ON r."order_id" = l."order_id"
      WHERE r."public_id" = ${input.returnPublicId}`),
  ])
  const ret = retRows[0]
  if (!ret || String(ret.state) !== "received" || Number(ret.replaced) === 1) return null

  const ordered = new Map(orderLines.map((l) => [Number(l.id), Number(l.quantity)]))
  const returned = new Map<number, number>()
  let last: { id: number; updatedAt: number } | null = null
  for (const row of received) {
    for (const line of storedLines(row.lines)) {
      returned.set(line.orderLineId, (returned.get(line.orderLineId) ?? 0) + line.quantity)
    }
    const candidate = { id: Number(row.id), updatedAt: Number(row.updated_at) }
    if (
      !last ||
      candidate.updatedAt > last.updatedAt ||
      (candidate.updatedAt === last.updatedAt && candidate.id > last.id)
    ) {
      last = candidate
    }
  }
  const coversAll = [...ordered].every(([id, quantity]) => (returned.get(id) ?? 0) >= quantity)
  const isLast = last?.id === Number(ret.id)
  // shipping goes back once, on the withdrawal that completes the order
  const shipping = String(ret.kind) === "withdrawal" && coversAll && isLast

  const base = await loadRefundBase(platform, {
    orderPublicId: String(ret.order_public_id),
    returnPublicId: input.returnPublicId,
    lines: storedLines(ret.lines),
    shipping,
  })
  if (base.due <= 0) return null
  const plan = planCoverage(base, (id) => Boolean(input.methodOf(id)?.handler.refund))
  return plan.manual
}
