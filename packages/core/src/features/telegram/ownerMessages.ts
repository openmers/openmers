import { checkoutReservations, customers, orderLines, orders, paymentMethods } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { JobHandler, JobHandlers } from "../../jobs/types"
import { addressTextLines } from "../../lib/address"
import { escapeHtml } from "../../lib/html"
import { localeOf } from "../../lib/locale"
import { formatPrice } from "../../lib/money"
import { personalizationLabelsSql } from "../../lib/personalization"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import { shopScene, type TelegramMessage } from "../messages"
import { adminLink, type DeliveryOptions, notificationPublicId, readableLines } from "../notify"
import { enqueueStatement } from "../outbox"
import { telegramRow } from "./connection"
import { sendTelegramOnce } from "./send"

export const TELEGRAM_NEW_ORDER_EVENT = "telegram.new_order"
/** Leaves room for the end of a message; a long order is cut, the admin shows the rest. */
const TEXT_MAX = 3500

/** `order.placed`: the owner who opened the bot from the settings hears of it, one message per order. */
export const telegramNewOrder: JobHandler = async (job, { platform: p, now }) => {
  const { order } = job.payload
  if (typeof order !== "string") return
  const [row] = await p.db
    .select({ channelId: orders.channelId })
    .from(orders)
    .where(eq(orders.publicId, order))
    .limit(1)
  if (!row || !(await telegramRow(p, row.channelId))?.testChat) return
  const publicId = await notificationPublicId([order, TELEGRAM_NEW_ORDER_EVENT])
  const dedupeKey = `notify:${publicId}`
  const event = TELEGRAM_NEW_ORDER_EVENT
  await p.atomic([
    enqueueStatement(p.db, { publicId, kind: "notify", event, payload: { order }, dedupeKey }, now),
  ])
}

async function loadOrder(p: Pick<Platform, "db">, publicId: string) {
  const [order] = await p.db
    .select({
      id: orders.id,
      number: orders.number,
      channelId: orders.channelId,
      currency: orders.currency,
      totalGross: orders.totalGross,
      address: orders.shippingAddress,
      payment: paymentMethods.name,
      firstName: customers.firstName,
      lastName: customers.lastName,
      email: customers.email,
      shipping: sql<string | null>`(SELECT s."method_name" FROM "order_shipping_lines" s
        WHERE s."order_id" = "orders"."id" ORDER BY s."id" LIMIT 1)`,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .leftJoin(checkoutReservations, eq(checkoutReservations.id, orders.reservationId))
    .leftJoin(paymentMethods, eq(paymentMethods.id, checkoutReservations.paymentMethodId))
    .where(eq(orders.publicId, publicId))
    .limit(1)
  return order ?? null
}

type Order = NonNullable<Awaited<ReturnType<typeof loadOrder>>>

/** What was bought, what it comes to, who bought it and where it goes. */
async function orderText(p: Pick<Platform, "db">, order: Order, lang: string): Promise<string> {
  const write = { locale: localeOf(lang) }
  const rows = await p.db
    .select({
      name: orderLines.name,
      quantity: orderLines.quantity,
      personalization: orderLines.personalization,
      personalizationLabels: personalizationLabelsSql(orderLines.variantId),
    })
    .from(orderLines)
    .where(eq(orderLines.orderId, order.id))
  const lines = await readableLines(p, { channelId: order.channelId, lang }, rows)
  const { payment: paymentMethod, shipping: method } = order
  const address = addressTextLines(order.address ?? null, lang)
  const customerName =
    [order.firstName, order.lastName].filter(Boolean).join(" ") || String(order.email ?? "")
  return [
    lines.flatMap((line) => [
      `${line.quantity} × ${line.name}`,
      ...line.personalization.map(({ label, value }) => `   ${label}: ${value}`),
    ]),
    [
      m.mail_total({ total: formatPrice(order.totalGross, order.currency, lang) }, write),
      ...(paymentMethod ? [m.mail_payment({ paymentMethod }, write)] : []),
      ...(method ? [m.mail_warehouse_shipping({ method }, write)] : []),
    ],
    [
      m.mail_customer({ customerName }, write),
      ...(order.email && order.email !== customerName ? [order.email] : []),
    ],
    address.length > 0 ? [m.mail_delivery_address({}, write), ...address] : [],
  ]
    .filter((part) => part.length > 0)
    .map((part) => part.join("\n"))
    .join("\n\n")
}

export const createTelegramHandlers = ({ urls = {} }: DeliveryOptions): JobHandlers => ({
  [TELEGRAM_NEW_ORDER_EVENT]: async (job, { platform: p, now }) => {
    const publicId = String(job.payload.order)
    const order = await loadOrder(p, publicId)
    // They may have written STOP, or the bot may be gone, in between.
    const chatId = order && (await telegramRow(p, order.channelId))?.testChat
    if (!chatId) return
    const { channelId, number } = order
    const { lang } = await shopScene(p, channelId, null)
    const write = { locale: localeOf(lang) }
    const text = await orderText(p, order, lang)
    const cut = text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX)}…` : text
    const url = await adminLink(p, urls, channelId, `/admin/orders/${publicId}`)
    const message: TelegramMessage = {
      html: `<b>${escapeHtml(m.mail_new_order({ number }, write))}</b>\n\n${escapeHtml(cut)}`,
      footer: "",
      image: null,
      // Telegram refuses a button without a whole address.
      buttons: /^https?:/.test(url) ? [{ label: m.mail_open_the_order({}, write), url }] : [],
    }
    await sendTelegramOnce(p, { job, channelId, chatId, message, now })
  },
})
