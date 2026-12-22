// `checkout.transfer_waiting` consumer: the active super admins of the channel learn that a buyer will
// pay by bank transfer. One already confirmed or given up is no news.
import { channels, checkoutReservations, customers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { buildBankTransferData } from "../types"
import { adminLink, type SiteUrls } from "./links"
import { resolveChannel } from "./message"
import { superAdminEmails } from "./newOrderAdmin"
import { buildNotifyStatements, customerName } from "./shared"

/** Event written next to the buyer's own mail; `instructions` are those shown to the buyer. */
export const TRANSFER_WAITING_EVENT = "checkout.transfer_waiting"

const WAITING = new Set<string>(["active", "payment_pending"])

export const createTransferWaitingAdminHandler =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    const { reservation: publicId, channelId, customerId, instructions } = job.payload
    if (
      typeof publicId !== "string" ||
      typeof channelId !== "number" ||
      typeof customerId !== "number"
    )
      return
    const p = ctx.platform
    const [reservation] = await p.db
      .select({ status: checkoutReservations.status })
      .from(checkoutReservations)
      .where(eq(checkoutReservations.publicId, publicId))
      .limit(1)
    if (!reservation || !WAITING.has(reservation.status)) return
    const [customer] = await p.db
      .select({
        email: customers.email,
        firstName: customers.firstName,
        lastName: customers.lastName,
      })
      .from(customers)
      .where(eq(customers.id, customerId))
      .limit(1)
    const [channel] = await p.db
      .select({ timezone: channels.timezone })
      .from(channels)
      .where(eq(channels.id, channelId))
      .limit(1)
    if (!customer || !channel) return

    // The merchant reads it: the shop's language, not the buyer's.
    const lang = (await resolveChannel(p, channelId))?.lang ?? "en"
    const transfer = buildBankTransferData(
      { customerName: customerName(customer), timezone: channel.timezone, instructions },
      lang,
    )
    if (!transfer) return
    const data = {
      customerName: transfer.customerName,
      amount: transfer.amount,
      reference: transfer.reference,
      payBy: transfer.payBy,
      link: await adminLink(p, urls, channelId, "/admin/orders"),
    }
    const emails = await superAdminEmails(p, channelId)
    const statements = await Promise.all(
      emails.map((recipient) =>
        buildNotifyStatements(p, {
          now: ctx.now,
          sourcePublicId: job.publicId,
          type: "transfer_waiting_admin",
          salesChannelId: channelId,
          lang,
          recipient,
          data,
        }),
      ),
    )
    if (statements.length > 0) await p.atomic(statements.flat())
  }
