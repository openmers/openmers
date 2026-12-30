import { fulfillments, orders } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { JobContext, JobHandler, OutboxJob } from "../../../jobs/types"
import { toE164 } from "../../../lib/phone"
import { trackingUrl } from "../../../lib/tracking"
import { orderPickup } from "../../orders/queries/orderPickup"
import { enqueueStatement } from "../../outbox"
import { NOTIFY_SEND_TOPIC, notificationPublicId } from "../handlers/shared"
import type { SmsSource } from "../ports/sms"
import { smsEnabled } from "./smsEnabled"
import type { OrderSmsData, SmsType } from "./texts"

/** The e-mail fan-out of an order event, then one SMS row for the same event. */
export const withOrderSms =
  (type: SmsType, handler: JobHandler, source: SmsSource): JobHandler =>
  async (job, ctx) => {
    await handler(job, ctx)
    await enqueueOrderSms(type, job, ctx, source)
  }

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")

/** No usable phone number on the delivery address, or a digital shipment: nobody to write to. */
async function enqueueOrderSms(
  event: SmsType,
  job: OutboxJob,
  ctx: JobContext,
  source: SmsSource,
): Promise<void> {
  const { db } = ctx.platform
  const [order] = await db
    .select({
      id: orders.id,
      number: orders.number,
      channelId: orders.channelId,
      lang: orders.lang,
      address: orders.shippingAddress,
    })
    .from(orders)
    .where(eq(orders.publicId, text(job.payload.order)))
    .limit(1)
  if (!order) return
  const address = (order.address ?? {}) as Record<string, unknown>
  const phone = toE164(text(address.phone), text(address.country))
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return
  const pickup = event === "order_placed" ? null : await orderPickup(ctx.platform, order.id)
  // whoever collected the order knows it
  if (pickup && event === "order_delivered") return
  const type = pickup ? "order_ready" : event
  if (!(await smsEnabled(ctx.platform, order.channelId, type))) return
  // most shops never set one up, so nothing is written without somebody to send it
  const { platform, now } = ctx
  if (!(await source({ platform, now, channelId: order.channelId }))) return

  const data: OrderSmsData = { number: order.number, place: pickup?.name }
  if (type !== "order_placed") {
    const [parcel] = await db
      .select()
      .from(fulfillments)
      .where(
        and(
          eq(fulfillments.publicId, text(job.payload.fulfillment)),
          eq(fulfillments.orderId, order.id),
        ),
      )
      .limit(1)
    if (parcel?.kind !== "physical" || parcel.state === "cancelled") return
    data.carrier = parcel.carrier ?? undefined
    data.trackingNumber = parcel.trackingNumber ?? undefined
    data.trackingUrl = trackingUrl(parcel.trackingUrlTemplate, parcel.trackingNumber) ?? undefined
  }

  const publicId = await notificationPublicId([job.publicId, type, "sms", phone])
  await ctx.platform.atomic([
    enqueueStatement(
      db,
      {
        publicId,
        kind: "notify",
        event: NOTIFY_SEND_TOPIC,
        payload: {
          type,
          channel: "sms",
          salesChannelId: order.channelId,
          lang: order.lang,
          recipient: phone,
          about: { order: text(job.payload.order) },
          data,
        },
        dedupeKey: `notify:${publicId}`,
      },
      ctx.now,
    ),
  ])
}
