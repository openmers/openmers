import { channels, telegramChats } from "@openmers/db"
import { eq } from "drizzle-orm"
import { z } from "zod"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import { saysStop, shopScene } from "../messages"
import { constantTimeEqual } from "../secrets"
import { hookSecret, type TelegramBot, telegramBot, telegramRow } from "./bot"
import { leaveStatement, movedStatements } from "./chats"
import { isJoinLink } from "./links"
import { type OrderTap, pressOrderButton, type TelegramOrders, tapSchema } from "./orderButtons"
import type { TelegramPlatform, TelegramReply } from "./types"

const chat = z.object({
  id: z.number(),
  type: z.enum(["private", "group", "supergroup"]),
  title: z.string().optional(),
  first_name: z.string().optional(),
  username: z.string().optional(),
})
const update = z.object({
  message: z
    .object({ chat, text: z.string().optional(), migrate_to_chat_id: z.number().optional() })
    .optional()
    .catch(undefined),
  my_chat_member: z
    .object({ chat, new_chat_member: z.object({ status: z.string() }) })
    .optional()
    .catch(undefined),
  callback_query: tapSchema.optional().catch(undefined),
})

type HearCtx = { platform: TelegramPlatform; now: number; orders?: TelegramOrders }

/**
 * What Telegram reports to the shop. Returns false when the report is not from the bot of this
 * shop, and what to answer, if anything.
 */
export async function receiveTelegram(
  ctx: HearCtx,
  sent: { channel: string; raw: string; secret: string },
): Promise<false | TelegramReply | null> {
  const { platform: p } = ctx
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
  return hearTelegram(ctx, bot, body)
}

/**
 * Whoever opened a link of the settings gets the new orders from now on, a group too. STOP, blocking
 * the bot or taking it out of the group ends them. What else is written is not kept.
 */
export async function hearTelegram(
  { platform: p, now, orders }: HearCtx,
  bot: TelegramBot,
  body: unknown,
): Promise<TelegramReply | null> {
  const { message, my_chat_member: member, callback_query } = update.safeParse(body).data ?? {}
  if (callback_query && orders) {
    const tap: OrderTap = callback_query
    return pressOrderButton({ platform: p, now, orders }, bot, tap)
  }
  if (member && ["kicked", "left"].includes(member.new_chat_member.status))
    await p.atomic([leaveStatement(p.db, bot.channelId, String(member.chat.id))])
  if (!message) return null

  const chatId = String(message.chat.id)
  if (message.migrate_to_chat_id)
    await p.atomic(movedStatements(p.db, bot.channelId, chatId, String(message.migrate_to_chat_id)))
  const kind = message.chat.type === "private" ? "person" : "group"
  // In a group a command carries the name of the bot it is for.
  const [first = "", ...rest] = (message.text ?? "").trim().split(/\s+/)
  const [command = "", to] = first.split("@")
  if (to !== undefined && to.toLowerCase() !== bot.username.toLowerCase()) return null
  const text = [command, ...rest].join(" ")

  const { lang } = await shopScene(p, bot.channelId, null)
  const write = { locale: localeOf(lang) }
  const say = (words: string): TelegramReply => ({
    method: "sendMessage",
    chat_id: chatId,
    text: words,
  })
  // People in a group say "stop" to each other.
  if (kind === "person" ? saysStop(text) : text === "/stop") {
    await p.atomic([leaveStatement(p.db, bot.channelId, chatId)])
    return say(m.tg_stopped({}, write))
  }
  if (command !== "/start") return null
  if (!(await isJoinLink(bot.token, rest[0] ?? "", { kind, now })))
    return say(m.tg_owner_only({}, write))
  const { username, first_name, title } = message.chat
  const name = (username && kind === "person" ? `@${username}` : (title ?? first_name)) || chatId
  await p.db
    .insert(telegramChats)
    .values({ channelId: bot.channelId, chatId, kind, name, createdAt: now })
    .onConflictDoUpdate({
      target: [telegramChats.channelId, telegramChats.chatId],
      set: { name },
    })
  return say(m.tg_joined({}, write))
}
