import type { JobContext, JobHandler } from "../../../jobs/types"
import { channelDay } from "../../../lib/channelDay"
import { loadOrderReport, type ReportOrder } from "../queries/loadReportRows"
import { creditRefundTimes } from "../queries/orderCredit"
import { rebuildDay } from "../rebuild/rebuildDay"

/** Rebuilds the days the order's store credit was given back on; safe to repeat. */
export async function rebuildCreditRefundDays(
  ctx: Pick<JobContext, "platform" | "now">,
  order: Pick<ReportOrder, "id" | "channelId" | "timezone">,
): Promise<void> {
  const times = await creditRefundTimes(ctx.platform, order.id)
  for (const day of new Set(times.map((at) => channelDay(at, order.timezone)))) {
    await rebuildDay(ctx.platform, {
      channelId: order.channelId,
      day,
      timezone: order.timezone,
      now: ctx.now,
    })
  }
}

/** `order.credit_refunded`: a refund paid back as store credit counts on the day it was given. */
export const applyCreditRefunded: JobHandler = async (job, ctx) => {
  const orderPublicId = job.payload.order
  if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
  const order = await loadOrderReport(ctx.platform, orderPublicId)
  if (order) await rebuildCreditRefundDays(ctx, order)
}
