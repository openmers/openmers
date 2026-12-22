// `order.cancelled` admin fan-out: the owners learn that a buyer cancelled, before they pack the order. A
// cancellation the merchant made is no news to them.
import { orderEvents } from "@openmers/db"
import { and, desc, eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { adminLink, type SiteUrls } from "./links"
import { notifyOwners } from "./notifyOwners"
import { orderCancelledHandler } from "./orderCancelled"
import { customerName, loadOrderRecipient } from "./shared"

export const createOrderCancelledFanout =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    await orderCancelledHandler(job, ctx)
    const orderPublicId = job.payload.order
    if (typeof orderPublicId !== "string") return
    const p = ctx.platform
    const loaded = await loadOrderRecipient(p, orderPublicId)
    if (!loaded) return
    const { order, customer } = loaded
    const [event] = await p.db
      .select({ actor: orderEvents.actor })
      .from(orderEvents)
      .where(and(eq(orderEvents.orderId, order.id), eq(orderEvents.toState, "cancelled")))
      .orderBy(desc(orderEvents.id))
      .limit(1)
    if (event?.actor?.type !== "customer") return
    await notifyOwners(ctx, {
      sourcePublicId: job.publicId,
      type: "order_cancelled_admin",
      channelId: order.channelId,
      build: async () => ({
        number: order.number,
        customerName: customerName(customer),
        link: await adminLink(p, urls, order.channelId, `/admin/orders/${orderPublicId}`),
      }),
    })
  }
