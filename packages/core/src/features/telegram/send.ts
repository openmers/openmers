import { telegramBots, telegramSends } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { errorReason } from "../../lib/errorReason"
import type { Db } from "../../platform"
import { safeError } from "../notify"
import { telegram } from "./client"
import { telegramBot } from "./connection"
import { TelegramError, type TelegramPlatform } from "./types"

/** They blocked the bot or are gone. */
const FORBIDDEN = 403

/** Whoever wrote STOP or blocked the bot gets no more orders. */
export const leaveStatement = (db: Db, botId: string, chatId: string, now: number) =>
  db
    .update(telegramBots)
    .set({ testChat: null, testName: null, updatedAt: now })
    .where(and(eq(telegramBots.botId, botId), eq(telegramBots.testChat, chatId)))
    .toSQL()

export type TelegramDelivery = {
  /** The outbox job; a second run of it sends nothing twice. */
  job: { publicId: string }
  channelId: number
  chatId: string
  /** Only the few tags Telegram knows. */
  html: string
  button: { text: string; url: string } | null
  now: number
}

/** One message for one outbox job: sent and logged; a failure is logged and retried. */
export async function sendTelegramOnce(
  p: TelegramPlatform,
  { job, channelId, chatId, html, button, now }: TelegramDelivery,
): Promise<void> {
  const [known] = await p.db
    .select({ status: telegramSends.status })
    .from(telegramSends)
    .where(eq(telegramSends.outboxPublicId, job.publicId))
    .limit(1)
  if (known && known.status !== "failed") return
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
  try {
    await telegram(p, bot.token, (api) =>
      api.sendMessage({
        chat_id: chatId,
        text: html,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
        ...(button ? { reply_markup: { inline_keyboard: [[button]] } } : {}),
      }),
    )
  } catch (error) {
    if (error instanceof TelegramError && error.refusal === FORBIDDEN) {
      await p.atomic([log("blocked"), leaveStatement(p.db, bot.botId, chatId, now)])
      return
    }
    const reason = safeError(error, [chatId])
    await p.atomic([log("failed", reason)])
    throw new Error(reason)
  }
  // The message is out: a failed write must not fail the job, or the retry would send it again.
  await p
    .atomic([log("sent")])
    .catch((error) =>
      console.warn(`[telegram] sent mark failed for ${job.publicId}: ${errorReason(error)}`),
    )
}
