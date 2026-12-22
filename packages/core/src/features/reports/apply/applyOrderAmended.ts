import type { JobHandler } from "../../../jobs/types"
import { channelDay } from "../../../lib/channelDay"
import { loadOrderReport } from "../queries/loadReportRows"
import { rebuildDay } from "../rebuild/rebuildDay"

/**
 * `order.amended`: lines and totals changed after `order.placed` may already be booked, so the
 * order's placed day is rebuilt from the order tables. The rebuild also marks still-pending
 * `order.placed` / `order.cancelled` events applied, so no ordering of them counts twice.
 */
export const applyOrderAmended: JobHandler = async (job, ctx) => {
  const orderPublicId = job.payload.order
  if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
  const order = await loadOrderReport(ctx.platform, orderPublicId)
  if (!order) return
  await rebuildDay(ctx.platform, {
    channelId: order.channelId,
    day: channelDay(order.placedAt, order.timezone),
    timezone: order.timezone,
    now: ctx.now,
  })
}
