import { orders, telegramChats } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { JobHandler, JobHandlers } from "../../jobs/types"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import { shopScene } from "../messages"
import { adminLink, type DeliveryOptions, notificationPublicId } from "../notify"
import { enqueueStatement } from "../outbox"
import { telegramChatsOf, telegramRow } from "./bot"
import { menuButton } from "./orderButtons"
import { orderValues } from "./orderValues"
import { sendTelegramOnce, type TelegramButton } from "./send"
import { defaultTemplate, fillTemplate } from "./template"

export const TELEGRAM_NEW_ORDER_EVENT = "telegram.new_order"

/** `order.placed`: everybody chosen in the settings hears of it, one message each per order. */
export const telegramNewOrder: JobHandler = async (job, { platform: p, now }) => {
  const { order } = job.payload
  if (typeof order !== "string") return
  const [row] = await p.db
    .select({ channelId: orders.channelId })
    .from(orders)
    .where(eq(orders.publicId, order))
    .limit(1)
  const chats = row ? await telegramChatsOf(p, row.channelId) : []
  if (chats.length === 0) return
  const event = TELEGRAM_NEW_ORDER_EVENT
  await p.atomic(
    await Promise.all(
      chats.map(async ({ id }) => {
        const publicId = await notificationPublicId([order, event, String(id)])
        const payload = { order, chat: id }
        const dedupeKey = `notify:${publicId}`
        return enqueueStatement(p.db, { publicId, kind: "notify", event, payload, dedupeKey }, now)
      }),
    ),
  )
}

export const createTelegramHandlers = ({ urls = {} }: DeliveryOptions): JobHandlers => ({
  [TELEGRAM_NEW_ORDER_EVENT]: async (job, { platform: p, now }) => {
    const publicId = String(job.payload.order)
    // They may have written STOP, or the bot may be gone, in between.
    const [chat] = await p.db
      .select()
      .from(telegramChats)
      .where(eq(telegramChats.id, Number(job.payload.chat)))
      .limit(1)
    const order = chat && (await orderValues(p, publicId))
    const bot = chat && (await telegramRow(p, chat.channelId))
    if (!order || !bot || order.channelId !== chat.channelId) return
    const { channelId } = order
    const { lang } = await shopScene(p, channelId, null)
    const locale = localeOf(lang)
    const html = fillTemplate(bot.template ?? defaultTemplate(locale), order.values)
    const url = await adminLink(p, urls, channelId, `/admin/orders/${publicId}`)
    const buttons: TelegramButton[][] = []
    // Telegram refuses a button without a whole address.
    if (/^https?:/.test(url)) buttons.push([{ text: m.mail_open_the_order({}, { locale }), url }])
    if (bot.orderButtons) buttons.push([menuButton(publicId, locale)])
    await sendTelegramOnce(p, { job, chat, message: { html, buttons }, now })
  },
})
