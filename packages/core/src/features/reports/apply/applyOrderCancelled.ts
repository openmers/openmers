import type { JobHandler } from "../../../jobs/types"
import { channelDay } from "../../../lib/channelDay"
import { applyReportEvent } from "../apply/applyReportEvent"
import { cancelledProducts, cancelledSales } from "../delta/deltas"
import { loadCountedRefunds, loadOrderReport, loadRefundReport } from "../queries/loadReportRows"
import { rebuildCreditRefundDays } from "./applyCreditRefunded"
import { refundDeltas } from "./applyRefundSettled"

/**
 * `order.cancelled`: reverse the whole sale on the order's **placed** day, so the sale and its
 * reversal stay in one day row. A cancelled order's refunds stay out of the refund columns, so any
 * refund already counted (settled before this event was applied) is taken back out on its own day;
 * later `refund.settled` deliveries for the order add nothing.
 */
export const applyOrderCancelled: JobHandler = async (job, ctx) => {
  const orderPublicId = job.payload.order
  if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
  const order = await loadOrderReport(ctx.platform, orderPublicId)
  if (order?.state !== "cancelled") return
  const day = channelDay(order.placedAt, order.timezone)
  const sales = [cancelledSales(day, order.channelId, order.currency, order.totals)]
  const products = cancelledProducts(day, order.channelId, order.currency, order.lines)
  for (const refundPublicId of await loadCountedRefunds(ctx.platform, order.id)) {
    const refund = await loadRefundReport(ctx.platform, refundPublicId)
    if (!refund) continue
    const counted = refundDeltas(order, refund)
    sales.push({
      ...counted.sales,
      refundedAmount: -counted.sales.refundedAmount,
      refundCount: -counted.sales.refundCount,
    })
    for (const p of counted.products) products.push({ ...p, refundedQuantity: -p.refundedQuantity })
  }
  await applyReportEvent(ctx, job.publicId, sales, products)
  await rebuildCreditRefundDays(ctx, order)
}
