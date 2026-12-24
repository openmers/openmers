// `order.payment_due` consumer: mails the buyer that an order paid later is due soon or overdue. An
// order that was paid or cancelled in the meantime succeeds silently.
import { channels, orders } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { toNotificationLang } from "../types"
import { buildPaymentDueData } from "../types/payment_due"
import { buildNotifyStatements, customerName, loadOrderRecipient, orderLinkData } from "./shared"

export const paymentDueHandler: JobHandler = async (job, ctx) => {
  const orderPublicId = job.payload.order
  if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
  const p = ctx.platform
  const [due] = await p.db
    .select({ at: orders.paymentDueAt, state: orders.state, timeZone: channels.timezone })
    .from(orders)
    .innerJoin(channels, eq(channels.id, orders.channelId))
    .where(eq(orders.publicId, orderPublicId))
    .limit(1)
  const loaded = await loadOrderRecipient(p, orderPublicId)
  if (!loaded || due?.at == null || due.state === "cancelled") return
  const { order, customer, email } = loaded
  if (order.paymentStatus !== "awaiting") return
  const lang = toNotificationLang(order.lang)
  const data = buildPaymentDueData(
    { ...order, customerName: customerName(customer), dueAt: due.at, timeZone: due.timeZone },
    ctx.now,
    lang,
  )
  await p.atomic(
    await buildNotifyStatements(p, {
      now: ctx.now,
      sourcePublicId: job.publicId,
      type: "payment_due",
      salesChannelId: order.channelId,
      lang: order.lang,
      recipient: email,
      about: { order: orderPublicId },
      data: { ...data, ...orderLinkData(customer, orderPublicId) },
    }),
  )
}
