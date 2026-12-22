import type { JobHandler } from "../../../jobs/types"
import { channelDay } from "../../../lib/channelDay"
import { applyReportEvent } from "../apply/applyReportEvent"
import { type ProductDelta, refundProducts, refundSales, type SalesDelta } from "../delta/deltas"
import {
  loadOrderReport,
  loadRefundReport,
  type ReportOrder,
  type ReportRefund,
} from "../queries/loadReportRows"

/** The refund columns one counted refund adds, on its `created_at` day (channel time zone). */
export function refundDeltas(
  order: ReportOrder,
  refund: ReportRefund,
): { sales: SalesDelta; products: ProductDelta[] } {
  const day = channelDay(refund.createdAt, order.timezone)
  return {
    sales: refundSales(day, order.channelId, refund.currency, refund.amount),
    products: refundProducts(
      day,
      order.channelId,
      refund.currency,
      refund.returned.flatMap((item) => {
        const line = order.lines.find((l) => l.id === item.order_line_id)
        return line ? [{ variantId: line.variantId, quantity: item.quantity }] : []
      }),
    ),
  }
}

/**
 * `refund.settled`: add the refund to the refund columns only. A non-settled, zero or reversal
 * refund is consumed with no deltas. A cancelled order's refunds are left out of every refund
 * column (its whole sale is already reversed), and the event stays unapplied so
 * `order.cancelled` knows it was never counted.
 */
export const applyRefundSettled: JobHandler = async (job, ctx) => {
  const orderPublicId = job.payload.order
  const refundPublicId = job.payload.refund
  if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
  if (typeof refundPublicId !== "string" || refundPublicId.length === 0) return

  const order = await loadOrderReport(ctx.platform, orderPublicId)
  if (!order || order.state === "cancelled") return
  const refund = await loadRefundReport(ctx.platform, refundPublicId)
  if (!refund || refund.orderId !== order.id) return

  if (refund.state !== "settled" || refund.amount <= 0 || refund.reversesRefundId !== null) {
    await applyReportEvent(ctx, job.publicId, [], [])
    return
  }

  const { sales, products } = refundDeltas(order, refund)
  await applyReportEvent(ctx, job.publicId, [sales], products)
}
