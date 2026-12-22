// `order.placed` admin fan-out (15-bildirimler §2): every active super admin gets one row. It runs
// next to `orderPlacedHandler`, so a retried event reuses the deterministic ids and sends nothing
// twice. No admin or no order means nothing is written and the job still succeeds.
import { checkoutReservations, customers, orders, paymentMethods } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { buildNewOrderAdminData } from "../types"
import { adminLink, type SiteUrls } from "./links"
import { notifyOwners } from "./notifyOwners"
import { customerName } from "./shared"

export const createNewOrderAdminHandler =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    const orderPublicId = job.payload.order
    if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
    const p = ctx.platform

    const [order] = await p.db
      .select({
        id: orders.id,
        number: orders.number,
        channelId: orders.channelId,
        customerId: orders.customerId,
        currency: orders.currency,
        totalGross: orders.totalGross,
        paymentMethod: paymentMethods.name,
      })
      .from(orders)
      .leftJoin(checkoutReservations, eq(checkoutReservations.id, orders.reservationId))
      .leftJoin(paymentMethods, eq(paymentMethods.id, checkoutReservations.paymentMethodId))
      .where(eq(orders.publicId, orderPublicId))
      .limit(1)
    if (!order) return

    const [customer] = await p.db
      .select({
        email: customers.email,
        firstName: customers.firstName,
        lastName: customers.lastName,
      })
      .from(customers)
      .where(eq(customers.id, order.customerId))
      .limit(1)
    if (!customer) return

    await notifyOwners(ctx, {
      sourcePublicId: job.publicId,
      type: "new_order_admin",
      channelId: order.channelId,
      build: async (lang) =>
        buildNewOrderAdminData(
          {
            number: order.number,
            customerName: customerName(customer),
            currency: order.currency,
            totalGross: order.totalGross,
            paymentMethod: order.paymentMethod,
            link: await adminLink(p, urls, order.channelId, `/admin/orders/${orderPublicId}`),
          },
          lang,
        ),
    })
  }
