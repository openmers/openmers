import {
  channels,
  checkoutReservations,
  customers,
  orderLines,
  orderNotes,
  orders,
  paymentMethods,
} from "@openmers/db"
import { and, asc, eq, isNull, sql } from "drizzle-orm"
import { addressTextLines } from "../../lib/address"
import { localeOf } from "../../lib/locale"
import { formatPrice } from "../../lib/money"
import { personalizationLabelsSql } from "../../lib/personalization"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import { shopScene } from "../messages"
import { readableLines } from "../notify"
import type { telegramRow } from "./bot"
import { defaultTemplate, fillTemplate, type TelegramValues } from "./template"

type Locale = ReturnType<typeof localeOf>
type Progress = Pick<typeof orders.$inferSelect, "state"> & {
  sent: (typeof orders.$inferSelect)["fulfillmentStatus"]
}

const SENT = {
  unfulfilled: m.tg_s_open,
  partially_fulfilled: m.tg_s_partly,
  fulfilled: m.tg_s_shipped,
  delivered: m.tg_s_delivered,
  returned: m.tg_s_returned,
} as const

/** Where the order stands, in one or two words. */
function statusName({ state, sent }: Progress, locale: Locale): string {
  if (state === "cancelled") return m.tg_s_cancelled({}, { locale })
  if (state === "completed" && sent !== "returned") return m.tg_s_completed({}, { locale })
  return SENT[sent]({}, { locale })
}

/** The message about an order as it stands now. */
export async function orderHtml(
  p: Pick<Platform, "db">,
  bot: NonNullable<Awaited<ReturnType<typeof telegramRow>>>,
  publicId: string,
  locale: Locale,
): Promise<string | null> {
  const order = await orderValues(p, publicId)
  if (!order || order.channelId !== bot.channelId) return null
  return fillTemplate(bot.template ?? defaultTemplate(locale), order.values)
}

/** What was bought, what it comes to, who bought it and where it goes. */
export async function orderValues(
  p: Pick<Platform, "db">,
  publicId: string,
): Promise<{ channelId: number; values: TelegramValues } | null> {
  const [order] = await p.db
    .select({
      id: orders.id,
      number: orders.number,
      state: orders.state,
      sent: orders.fulfillmentStatus,
      channelId: orders.channelId,
      currency: orders.currency,
      totalGross: orders.totalGross,
      address: orders.shippingAddress,
      payment: paymentMethods.name,
      firstName: customers.firstName,
      lastName: customers.lastName,
      email: customers.email,
      customerPhone: customers.phone,
      shipping: sql<string | null>`(SELECT s."method_name" FROM "order_shipping_lines" s
        WHERE s."order_id" = "orders"."id" ORDER BY s."id" LIMIT 1)`,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .leftJoin(checkoutReservations, eq(checkoutReservations.id, orders.reservationId))
    .leftJoin(paymentMethods, eq(paymentMethods.id, checkoutReservations.paymentMethodId))
    .where(eq(orders.publicId, publicId))
    .limit(1)
  if (!order) return null
  const { channelId } = order
  const { lang, shopName } = await shopScene(p, channelId, null)
  const rows = await p.db
    .select({
      name: orderLines.name,
      quantity: orderLines.quantity,
      personalization: orderLines.personalization,
      personalizationLabels: personalizationLabelsSql(orderLines.variantId),
    })
    .from(orderLines)
    .where(eq(orderLines.orderId, order.id))
  const lines = await readableLines(p, { channelId, lang }, rows)
  const notes = await p.db
    .select({ body: orderNotes.body })
    .from(orderNotes)
    .where(
      and(
        eq(orderNotes.orderId, order.id),
        eq(orderNotes.visibility, "customer"),
        isNull(orderNotes.deletedAt),
      ),
    )
    .orderBy(asc(orderNotes.id))
  const email = order.email ?? ""
  const customer = [order.firstName, order.lastName].filter(Boolean).join(" ") || email
  return {
    channelId,
    values: {
      order_number: order.number,
      products: lines
        .flatMap((line) => [
          `${line.quantity} × ${line.name}`,
          ...line.personalization.map(({ label, value }) => `   ${label}: ${value}`),
        ])
        .join("\n"),
      total: formatPrice(order.totalGross, order.currency, lang),
      payment: order.payment ?? "",
      shipping: order.shipping ?? "",
      status: statusName(order, localeOf(lang)),
      customer,
      email: email === customer ? "" : email,
      phone: String(order.address?.phone ?? order.customerPhone ?? ""),
      address: addressTextLines(order.address ?? null, lang).join("\n"),
      note: notes.map(({ body }) => body).join("\n"),
      shop: shopName,
    },
  }
}

/** A made-up order, to see how the message looks. */
export async function sampleValues(
  p: Pick<Platform, "db">,
  channelId: number,
): Promise<TelegramValues> {
  const { lang, shopName } = await shopScene(p, channelId, null)
  const [channel] = await p.db
    .select({ currency: channels.defaultCurrency })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  const write = { locale: localeOf(lang) }
  return {
    order_number: "1001",
    products: `2 × ${m.tg_sample_product({}, write)}`,
    total: formatPrice(25_000, channel?.currency ?? "USD", lang),
    payment: m.tg_sample_payment({}, write),
    shipping: m.tg_sample_shipping({}, write),
    status: m.tg_s_open({}, write),
    customer: "Ada Lovelace",
    email: "ada@example.com",
    phone: "+15550100000",
    address: "Ada Lovelace\n1 Example Street\n+15550100000",
    note: m.tg_sample_note({}, write),
    shop: shopName,
  }
}
