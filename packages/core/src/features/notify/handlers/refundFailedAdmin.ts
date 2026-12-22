// `refund.failed` admin fan-out: the active super admins of the order's channel learn that a refund
// did not reach the customer. The customer is not written to: the merchant settles it with them.
import { refunds } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { buildRefundSettledData } from "../types"
import { adminLink, type SiteUrls } from "./links"
import { notifyOwners } from "./notifyOwners"
import { customerName, loadOrderRecipient } from "./shared"

export const createRefundFailedAdminHandler =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    const { order: orderPublicId, refund: refundPublicId } = job.payload
    if (typeof orderPublicId !== "string" || typeof refundPublicId !== "string") return
    const p = ctx.platform
    const loaded = await loadOrderRecipient(p, orderPublicId)
    if (!loaded) return
    const { order, customer } = loaded
    const [refund] = await p.db
      .select({ amount: refunds.amount, currency: refunds.currency })
      .from(refunds)
      .where(and(eq(refunds.publicId, refundPublicId), eq(refunds.orderId, order.id)))
      .limit(1)
    if (!refund) return

    await notifyOwners(ctx, {
      sourcePublicId: job.publicId,
      type: "refund_failed_admin",
      channelId: order.channelId,
      build: async (lang) => ({
        ...buildRefundSettledData(
          { number: order.number, customerName: customerName(customer), ...refund },
          lang,
        ),
        link: await adminLink(p, urls, order.channelId, `/admin/orders/${orderPublicId}`),
      }),
    })
  }
