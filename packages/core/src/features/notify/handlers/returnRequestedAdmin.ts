// `return.requested` admin fan-out: the active super admins of the order's channel learn that a buyer
// asked for a return. One the merchant records themselves is no news to them.
import type { JobHandler } from "../../../jobs/types"
import { adminLink, type SiteUrls } from "./links"
import { resolveChannel } from "./message"
import { superAdminEmails } from "./newOrderAdmin"
import { loadReturnLines } from "./returnLines"
import { buildNotifyStatements, customerName, loadOrderRecipient } from "./shared"

export const createReturnRequestedAdminHandler =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    const { order: orderPublicId, return: returnPublicId } = job.payload
    if (typeof orderPublicId !== "string" || typeof returnPublicId !== "string") return
    const p = ctx.platform
    const loaded = await loadOrderRecipient(p, orderPublicId)
    if (!loaded) return
    const { order, customer } = loaded
    const ret = await loadReturnLines(p, order.id, returnPublicId)
    if (ret?.noticeChannel !== "form") return

    // The merchant reads it: the shop's language, not the buyer's.
    const lang = (await resolveChannel(p, order.channelId))?.lang ?? "en"
    const data = {
      number: order.number,
      customerName: customerName(customer),
      lines: ret.lines.map(({ name, quantity }) => ({ name, quantity })),
      ...(ret.reason ? { reason: ret.reason } : {}),
      link: await adminLink(p, urls, order.channelId, `/admin/orders/${orderPublicId}`),
    }
    const emails = await superAdminEmails(p, order.channelId)
    const statements = await Promise.all(
      emails.map((recipient) =>
        buildNotifyStatements(p, {
          now: ctx.now,
          sourcePublicId: job.publicId,
          type: "return_requested_admin",
          salesChannelId: order.channelId,
          lang,
          recipient,
          data,
        }),
      ),
    )
    if (statements.length > 0) await p.atomic(statements.flat())
  }
