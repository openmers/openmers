// `return.requested` admin fan-out: the active super admins of the order's channel learn that a buyer
// asked for a return. One the merchant records themselves is no news to them.
import type { JobHandler } from "../../../jobs/types"
import { adminLink, type SiteUrls } from "./links"
import { notifyOwners } from "./notifyOwners"
import { loadReturnLines } from "./returnLines"
import { customerName, loadOrderRecipient } from "./shared"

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

    await notifyOwners(ctx, {
      sourcePublicId: job.publicId,
      type: "return_requested_admin",
      channelId: order.channelId,
      build: async () => ({
        number: order.number,
        customerName: customerName(customer),
        lines: ret.lines.map(({ name, quantity }) => ({ name, quantity })),
        ...(ret.reason ? { reason: ret.reason } : {}),
        link: await adminLink(p, urls, order.channelId, `/admin/orders/${orderPublicId}`),
      }),
    })
  }
