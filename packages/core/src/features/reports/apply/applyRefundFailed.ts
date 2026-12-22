import type { JobHandler } from "../../../jobs/types"
import { channelDay } from "../../../lib/channelDay"
import { loadOrderReport, loadRefundReport } from "../queries/loadReportRows"
import { rebuildDay } from "../rebuild/rebuildDay"

/**
 * `refund.failed`: a refund that may already be booked did not go through. Its day is rebuilt, which
 * counts settled refunds only; a `refund.settled` delivered after this finds it failed and adds
 * nothing.
 */
export const applyRefundFailed: JobHandler = async (job, ctx) => {
  const { order: orderPublicId, refund: refundPublicId } = job.payload
  if (typeof orderPublicId !== "string" || typeof refundPublicId !== "string") return
  const order = await loadOrderReport(ctx.platform, orderPublicId)
  const refund = await loadRefundReport(ctx.platform, refundPublicId)
  if (!order || !refund) return
  await rebuildDay(ctx.platform, {
    channelId: order.channelId,
    day: channelDay(refund.createdAt, order.timezone),
    timezone: order.timezone,
    now: ctx.now,
  })
}
