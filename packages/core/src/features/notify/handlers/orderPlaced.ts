// `order.placed` consumer (15-bildirimler §6): load the order, take the notification snapshot, then
// enqueue one `notify` row per recipient and channel. An order whose manual payment is still due
// sends `payment_pending` instead of `order_placed`, so the customer reads one consistent e-mail.
// No e-mail on the order means there is nobody to notify, so the job succeeds without writing.
import { checkoutReservations, orderLines, orders, paymentMethods } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { personalizationLabelsSql } from "../../../lib/personalization"
import { loadShopTexts, shopTextIn } from "../../settings"
import { buildOrderPlacedData, buildPaymentPendingData, toNotificationLang } from "../types"
import { readableLines } from "./readableLines"
import { buildNotifyStatements, customerName, loadOrderRecipient, orderLinkData } from "./shared"

export { NOTIFY_SEND_TOPIC, notificationPublicId } from "./shared"

export const orderPlacedHandler: JobHandler = async (job, ctx) => {
  const orderPublicId = job.payload.order
  if (typeof orderPublicId !== "string" || orderPublicId.length === 0) return
  const p = ctx.platform
  const loaded = await loadOrderRecipient(p, orderPublicId)
  if (!loaded) return
  const { order, customer, email } = loaded

  const lang = toNotificationLang(order.lang)
  // An unpaid manual order (e.g. cash on delivery) is not a plain confirmation yet.
  const pendingPayment = order.paymentStatus === "awaiting"
  const type = pendingPayment ? "payment_pending" : "order_placed"
  const [lines, [details]] = await Promise.all([
    p.db
      .select({
        name: orderLines.name,
        quantity: orderLines.quantity,
        unitPriceGross: orderLines.unitPriceGross,
        personalization: orderLines.personalization,
        personalizationLabels: personalizationLabelsSql(orderLines.variantId),
        setParts: orderLines.setParts,
        giftCard: orderLines.giftCard,
      })
      .from(orderLines)
      .where(eq(orderLines.orderId, order.id)),
    p.db
      .select({ shippingAddress: orders.shippingAddress, paymentMethod: paymentMethods.name })
      .from(orders)
      .leftJoin(checkoutReservations, eq(checkoutReservations.id, orders.reservationId))
      .leftJoin(paymentMethods, eq(paymentMethods.id, checkoutReservations.paymentMethodId))
      .where(eq(orders.id, order.id)),
  ])
  const paymentMethod =
    details?.paymentMethod &&
    shopTextIn(await loadShopTexts(p.db, order.channelId), order.lang, details.paymentMethod)
  const readable = await readableLines(p, order, lines)
  const build = pendingPayment ? buildPaymentPendingData : buildOrderPlacedData
  const data = {
    ...build(
      {
        ...order,
        ...details,
        paymentMethod,
        customerName: customerName(customer),
        lines: readable,
      },
      lang,
    ),
    ...orderLinkData(customer, orderPublicId),
    ...(!pendingPayment && lines.some((line) => line.giftCard) ? { giftCards: true } : {}),
  }

  const statements = await buildNotifyStatements(p, {
    now: ctx.now,
    sourcePublicId: job.publicId,
    type,
    salesChannelId: order.channelId,
    lang: order.lang,
    recipient: email,
    about: { order: orderPublicId },
    data,
  })
  if (statements.length > 0) await p.atomic(statements)
}
