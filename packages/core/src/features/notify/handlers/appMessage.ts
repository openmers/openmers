import { customers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { type NotificationLang, toNotificationLang } from "../types"
import { resolveChannel } from "./message"
import { buildNotifyStatements, customerName, loadOrderRecipient, orderLinkData } from "./shared"

export type AppMessage = {
  /** The app, and its own key for this message: the same key is sent once. */
  app: string
  key: string
  /** Who gets it: the buyer of an order, or a customer. Never an address, so an app cannot write to anyone else. */
  to: { order: string } | { customer: string }
  channelId: number
  text(lang: NotificationLang): { subject: string; body: string }
}

async function recipient(p: Pick<Platform, "db">, message: AppMessage) {
  if ("order" in message.to) {
    const loaded = await loadOrderRecipient(p, message.to.order)
    return (
      loaded && {
        customer: loaded.customer,
        lang: loaded.order.lang,
        channelId: loaded.order.channelId,
        link: orderLinkData(loaded.customer, message.to.order),
      }
    )
  }
  const [customer] = await p.db
    .select({
      email: customers.email,
      firstName: customers.firstName,
      lastName: customers.lastName,
      locale: customers.locale,
      state: customers.state,
    })
    .from(customers)
    .where(eq(customers.publicId, message.to.customer))
    .limit(1)
  if (!customer?.email || customer.state === "anonymized") return null
  const channel = await resolveChannel(p, message.channelId)
  return {
    customer,
    lang: customer.locale ?? channel?.lang,
    channelId: message.channelId,
    link: {},
  }
}

/** Queues one e-mail to a buyer. `null` when there is nobody to write to; else what they will read. */
export async function queueAppMessage(
  p: Pick<Platform, "db" | "atomic">,
  message: AppMessage,
  options: { now: number; dryRun?: boolean },
): Promise<{ subject: string; body: string } | null> {
  const to = await recipient(p, message)
  if (!to) return null
  const lang = toNotificationLang(to.lang)
  const { subject, body } = message.text(lang)
  if (options.dryRun) return { subject, body }
  const statements = await buildNotifyStatements(p, {
    now: options.now,
    sourcePublicId: `app:${message.app}:${message.key}`,
    type: "app_message",
    salesChannelId: to.channelId,
    lang,
    recipient: to.customer.email,
    data: {
      customerName: customerName(to.customer),
      subject,
      paragraphs: body
        .split(/\n+/)
        .filter((text) => text.trim() !== "")
        .map((text) => ({ text })),
      ...to.link,
    },
  })
  await p.atomic(statements)
  return { subject, body }
}
