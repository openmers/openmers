import { channels, customers, telegramBots } from "@openmers/db"
import { and, eq, isNull } from "drizzle-orm"
import { z } from "zod"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import { type CustomersCtx, telegramConsent, telegramConsentStatement } from "../customers"
import { saysStop, shopScene } from "../messages"
import { constantTimeEqual } from "../secrets"
import { hookSecret, telegramBot, telegramRow } from "./connection"
import { readStart, TESTER } from "./links"
import { forgetChatStatements, keepOrderChatStatement, startedOrder } from "./orderChats"
import { firstMessageStatements } from "./orderMessages"
import type { TelegramPlatform } from "./types"

/** Only a chat with one person counts; what is said in a group changes nothing. */
const chat = z.object({
  id: z.number(),
  type: z.literal("private"),
  first_name: z.string().optional(),
  username: z.string().optional(),
})
const update = z.object({
  message: z.object({ chat, text: z.string() }).optional().catch(undefined),
  my_chat_member: z
    .object({ chat, new_chat_member: z.object({ status: z.string() }) })
    .optional()
    .catch(undefined),
})

/** What Telegram does with our answer: it says this to whoever wrote. */
export type TelegramReply = { method: "sendMessage"; chat_id: string; text: string }

/**
 * What Telegram reports: whoever opened the link of their account or of an order gets messages from
 * now on, STOP or blocking the bot ends them. Returns false when the report is not from the bot of this shop, and
 * what to answer, if anything. What else is written is not kept.
 */
export async function receiveTelegram(
  ctx: CustomersCtx & { platform: TelegramPlatform },
  sent: { channel: string; raw: string; secret: string },
): Promise<false | TelegramReply | null> {
  const { platform: p, now } = ctx
  const [channel] = await p.db
    .select({ id: channels.id })
    .from(channels)
    .where(eq(channels.publicId, sent.channel))
    .limit(1)
  if (!channel || !(await telegramRow(p, channel.id))) return false
  const bot = await telegramBot(p, channel.id)
  if (!(await constantTimeEqual(sent.secret, await hookSecret(bot.token)))) return false
  let body: unknown = null
  try {
    body = JSON.parse(sent.raw)
  } catch {}
  const { message, my_chat_member: member } = update.safeParse(body).data ?? {}
  if (member?.new_chat_member.status === "kicked")
    await p.atomic(forgetChatStatements(p.db, bot.botId, String(member.chat.id), now))
  if (!message) return null

  const chatId = String(message.chat.id)
  const shop = await shopScene(p, channel.id, null)
  const say = (text: string): TelegramReply => ({ method: "sendMessage", chat_id: chatId, text })
  const text = message.text.trim()
  const write = { locale: localeOf(shop.lang) }
  if (saysStop(text)) {
    await p.atomic(forgetChatStatements(p.db, bot.botId, chatId, now))
    return say(m.tg_stopped({}, write))
  }
  const start = /^\/start(?:\s+(\S+))?$/.exec(text)
  if (!start) return null
  const who = start[1] ? await readStart(bot.token, start[1], now) : null
  if (who === TESTER) {
    const { username, first_name } = message.chat
    await p.db
      .update(telegramBots)
      .set({ testChat: chatId, testName: username ? `@${username}` : first_name, updatedAt: now })
      .where(eq(telegramBots.channelId, channel.id))
    return say(m.tg_tester({}, write))
  }
  const order = who ? await startedOrder(p, channel.id, who) : null
  if (order) {
    const { id: orderId, own, number } = order
    const customerId = own ? order.customerId : null
    await p.atomic([
      keepOrderChatStatement(p.db, { orderId, customerId, botId: bot.botId, chatId }, now),
      ...(await firstMessageStatements(p, order.publicId, chatId, now)),
    ])
    return say(m.tg_order_on({ number }, { locale: localeOf(order.lang) }))
  }
  const [customer] = who
    ? await p.db
        .select({ id: customers.id, locale: customers.locale })
        .from(customers)
        .where(
          and(
            eq(customers.publicId, who),
            eq(customers.state, "active"),
            isNull(customers.mergedInto),
          ),
        )
        .limit(1)
    : []
  if (!customer) return say(m.tg_open_account({}, write))
  const current = await telegramConsent(p, channel.id, customer.id)
  if (!current?.granted || current.chatId !== chatId) {
    const { botId } = bot
    const input = { customerId: customer.id, botId, chatId, granted: true }
    await p.atomic([telegramConsentStatement(p.db, { ...input, source: "account" }, now)])
  }
  const { lang, shopName } = await shopScene(p, channel.id, customer.locale)
  return say(m.tg_welcome({ shop: shopName || bot.name }, { locale: localeOf(lang) }))
}
