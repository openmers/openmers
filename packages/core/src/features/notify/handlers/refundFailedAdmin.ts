// `refund.failed` admin fan-out: the active super admins of the order's channel learn that a refund
// did not reach the customer. The customer is not written to: the merchant settles it with them.
import { refunds } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { buildRefundSettledData } from "../types"
import { adminLink, type SiteUrls } from "./links"
import { resolveChannel } from "./message"
import { superAdminEmails } from "./newOrderAdmin"
import { buildNotifyStatements, customerName, loadOrderRecipient } from "./shared"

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

    // The merchant reads it: the shop's language, not the buyer's.
    const lang = (await resolveChannel(p, order.channelId))?.lang ?? "en"
    const data = {
      ...buildRefundSettledData(
        { number: order.number, customerName: customerName(customer), ...refund },
        lang,
      ),
      link: await adminLink(p, urls, order.channelId, `/admin/orders/${orderPublicId}`),
    }
    const emails = await superAdminEmails(p, order.channelId)
    const statements = await Promise.all(
      emails.map((recipient) =>
        buildNotifyStatements(p, {
          now: ctx.now,
          sourcePublicId: job.publicId,
          type: "refund_failed_admin",
          salesChannelId: order.channelId,
          lang,
          recipient,
          data,
        }),
      ),
    )
    if (statements.length > 0) await p.atomic(statements.flat())
  }
