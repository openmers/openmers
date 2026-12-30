import type { JobHandlers, OutboxJob } from "../../jobs/types"
import { escapeHtml } from "../../lib/html"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import type { TelegramMessage } from "../messages"
import {
  type DeliveryOptions,
  notificationPublicId,
  type OrderChat,
  orderMailText,
  orderOfMail,
  orderPlacedMessage,
} from "../notify"
import { enqueueStatement } from "../outbox"
import { orderChat } from "./orderChats"
import { sendTelegramOnce } from "./send"

export const TELEGRAM_ORDER_EVENT = "telegram.order"
/** Leaves room for the end of a message; a long order is cut, its page shows the rest. */
const TEXT_MAX = 3500

type Payload = Record<string, unknown>

/** The first message is sent once per chat, whether the mail or the buyer's Start comes first. */
const FIRST = new Set<unknown>(["order_placed", "payment_pending"])

async function messageStatement(
  p: Pick<Platform, "db">,
  payload: Payload,
  input: { source: string; chatId: string; now: number },
) {
  const source = FIRST.has(payload.type) ? String(orderOfMail(payload)) : input.source
  const parts = [source, String(payload.type), "telegram", input.chatId]
  const publicId = await notificationPublicId(parts)
  return enqueueStatement(
    p.db,
    {
      publicId,
      kind: "notify",
      event: TELEGRAM_ORDER_EVENT,
      payload,
      dedupeKey: `notify:${publicId}`,
    },
    input.now,
  )
}

/** Next to every order mail: a message for the buyer who asked for it on Telegram. */
export const telegramOrderChat: OrderChat = async (job: OutboxJob, { platform: p, now }) => {
  const order = orderOfMail(job.payload)
  const { salesChannelId } = job.payload
  if (!order || typeof salesChannelId !== "number") return
  const chat = await orderChat(p, salesChannelId, order)
  if (!chat?.chatId) return
  const input = { source: job.publicId, chatId: chat.chatId, now }
  await p.atomic([await messageStatement(p, job.payload, input)])
}

/** What the order is about, for somebody who joined after the mail went out. */
export async function firstMessageStatements(
  p: Pick<Platform, "db">,
  orderPublicId: string,
  chatId: string,
  now: number,
) {
  const message = await orderPlacedMessage(p, orderPublicId)
  if (!message) return []
  const payload = { ...message, channel: "email" }
  return [await messageStatement(p, payload, { source: orderPublicId, chatId, now })]
}

export const createTelegramHandlers = ({ urls }: DeliveryOptions): JobHandlers => ({
  [TELEGRAM_ORDER_EVENT]: async (job, ctx) => {
    const { platform: p, now } = ctx
    const order = orderOfMail(job.payload)
    const { salesChannelId: channelId, type } = job.payload
    if (!order || typeof channelId !== "number") return
    // They may have written STOP in between.
    const chat = await orderChat(p, channelId, order)
    const mail = chat?.chatId ? await orderMailText(ctx, job.payload, urls) : null
    if (!chat?.chatId || !mail) return
    const { title, text, url, lang } = mail
    const cut = text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX)}…` : text
    const message: TelegramMessage = {
      html: `<b>${escapeHtml(title)}</b>\n\n${escapeHtml(cut)}`,
      footer: "",
      image: null,
      buttons: url ? [{ label: m.mail_view_your_order({}, { locale: localeOf(lang) }), url }] : [],
    }
    const about = { type: String(type), order }
    await sendTelegramOnce(p, { job, channelId, chatId: chat.chatId, message, now, about })
  },
})
