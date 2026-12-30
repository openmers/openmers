import { type telegramChats, telegramSends } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { errorReason } from "../../lib/errorReason"
import { safeError } from "../notify"
import { type TelegramBot, telegramBot } from "./bot"
import { leaveStatement, movedStatements } from "./chats"
import { telegram } from "./client"
import { TelegramError, type TelegramPlatform } from "./types"

/** They blocked the bot or are gone. */
const FORBIDDEN = 403

export type TelegramButton = { text: string; url: string } | { text: string; callback_data: string }

/** `html` has only the few tags Telegram knows; each row of buttons stands on its own line. */
export type TelegramMessage = { html: string; buttons?: TelegramButton[][] }

type Chat = Pick<typeof telegramChats.$inferSelect, "channelId" | "chatId">

/** Writes to one person or group; answers false when they do not want it any more. */
export async function sendTelegram(
  p: TelegramPlatform,
  bot: TelegramBot,
  chat: Chat,
  message: TelegramMessage,
): Promise<boolean> {
  const { html, buttons = [] } = message
  try {
    await telegram(p, bot.token, (api) =>
      api.sendMessage({
        chat_id: chat.chatId,
        text: html,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        ...(buttons.length > 0 ? { reply_markup: { inline_keyboard: buttons } } : {}),
      }),
    )
    return true
  } catch (error) {
    if (!(error instanceof TelegramError)) throw error
    if (error.movedTo && error.movedTo !== chat.chatId) {
      await p.atomic(movedStatements(p.db, chat.channelId, chat.chatId, error.movedTo))
      return sendTelegram(p, bot, { ...chat, chatId: error.movedTo }, message)
    }
    if (error.refusal !== FORBIDDEN) throw error
    await p.atomic([leaveStatement(p.db, chat.channelId, chat.chatId)])
    return false
  }
}

export type TelegramDelivery = {
  /** The outbox job; a second run of it sends nothing twice. */
  job: { publicId: string }
  chat: Chat
  message: TelegramMessage
  now: number
}

/** One message for one outbox job: sent and logged; a failure is logged and retried. */
export async function sendTelegramOnce(
  p: TelegramPlatform,
  { job, chat, message, now }: TelegramDelivery,
): Promise<void> {
  const [known] = await p.db
    .select({ status: telegramSends.status })
    .from(telegramSends)
    .where(eq(telegramSends.outboxPublicId, job.publicId))
    .limit(1)
  if (known && known.status !== "failed") return
  const { channelId } = chat
  const log = (status: "sent" | "failed" | "blocked", error: string | null = null) =>
    p.db
      .insert(telegramSends)
      .values({ channelId, outboxPublicId: job.publicId, status, error, createdAt: now })
      .onConflictDoUpdate({
        target: telegramSends.outboxPublicId,
        set: { status, error },
        setWhere: sql`${telegramSends.status} = 'failed'`,
      })
      .toSQL()
  const bot = await telegramBot(p, channelId)
  let sent: boolean
  try {
    sent = await sendTelegram(p, bot, chat, message)
  } catch (error) {
    const reason = safeError(error, [chat.chatId])
    await p.atomic([log("failed", reason)])
    throw new Error(reason)
  }
  // The message is out: a failed write must not fail the job, or the retry would send it again.
  await p
    .atomic([log(sent ? "sent" : "blocked")])
    .catch((error) =>
      console.warn(`[telegram] sent mark failed for ${job.publicId}: ${errorReason(error)}`),
    )
}
