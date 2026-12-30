import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { telegramSends } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { errorReason } from "../../lib/errorReason"
import type { AtomicStatement, Platform } from "../../platform"
import {
  renderTelegram,
  sampleScene,
  type TelegramMessage,
  telegramLook,
  telegramProblem,
} from "../messages"
import { type DeliveryOptions, safeError, shopLink } from "../notify"
import { telegram } from "./client"
import { telegramBot, telegramRow } from "./connection"
import { forgetChatStatements } from "./orderChats"
import { TelegramError, type TelegramPlatform } from "./types"

type Urls = DeliveryOptions["urls"]
type RenderPlatform = TelegramPlatform & Pick<Platform, "batch" | "storage">
type Bot = Awaited<ReturnType<typeof telegramBot>>

/** The customer blocked the bot or is gone. */
const FORBIDDEN = 403

const deliver = (
  p: TelegramPlatform,
  { token }: Bot,
  chatId: string,
  { html, footer, image, buttons }: TelegramMessage,
) =>
  telegram(p, token, (api) =>
    api.sendMessage({
      chat_id: chatId,
      text: footer ? `${html}\n\n<i>${footer}</i>` : html,
      parse_mode: "HTML",
      // The picture comes as the preview of its address: so the text may be longer than a caption.
      link_preview_options: image
        ? { url: image, prefer_large_media: true, show_above_text: true }
        : { is_disabled: true },
      ...(buttons.length > 0
        ? {
            reply_markup: {
              inline_keyboard: buttons.map(({ label, url }) => [{ text: label, url }]),
            },
          }
        : {}),
    }),
  )

export type TelegramDelivery = {
  /** The outbox job; a second run of it sends nothing twice. */
  job: { publicId: string }
  channelId: number
  chatId: string
  message: TelegramMessage
  now: number
  /** What the customer is told about which order; not for marketing. */
  about?: { type: string; order: string }
  /** Written together with the mark that it went out. */
  onSent?: AtomicStatement
  /** Written when the customer blocked the bot. */
  onBlocked?: AtomicStatement
}

/** One message for one outbox job: sent, logged and counted; a failure is logged and retried. */
export async function sendTelegramOnce(
  p: TelegramPlatform,
  input: TelegramDelivery,
): Promise<void> {
  const { job, channelId, chatId, now } = input
  const [known] = await p.db
    .select({ status: telegramSends.status })
    .from(telegramSends)
    .where(eq(telegramSends.outboxPublicId, job.publicId))
    .limit(1)
  if (known && known.status !== "failed") return
  const log = (status: "sent" | "failed" | "blocked", error: string | null = null) =>
    p.db
      .insert(telegramSends)
      .values({
        channelId,
        outboxPublicId: job.publicId,
        status,
        error,
        type: input.about?.type,
        orderPublicId: input.about?.order,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: telegramSends.outboxPublicId,
        set: { status, error },
        setWhere: sql`${telegramSends.status} = 'failed'`,
      })
      .toSQL()
  const bot = await telegramBot(p, channelId)
  try {
    await deliver(p, bot, chatId, input.message)
  } catch (error) {
    if (error instanceof TelegramError && error.refusal === FORBIDDEN) {
      await p.atomic([
        log("blocked"),
        ...forgetChatStatements(p.db, bot.botId, chatId, now),
        ...(input.onBlocked ? [input.onBlocked] : []),
      ])
      return
    }
    const reason = safeError(error, [chatId])
    await p.atomic([log("failed", reason)])
    throw new Error(reason)
  }
  // The message is out: a failed write must not fail the job, or the retry would send it again.
  await p
    .atomic([log("sent"), ...(input.onSent ? [input.onSent] : [])])
    .catch((error) =>
      console.warn(`[telegram] sent mark failed for ${job.publicId}: ${errorReason(error)}`),
    )
}

const sample = async (
  p: RenderPlatform,
  channelId: number,
  blocks: readonly MessageBlock[],
  urls: Urls,
) => renderTelegram(p, blocks, await sampleScene(p, channelId), { urls })

/** The message as it would arrive, with what Telegram would refuse about it. */
export async function previewTelegram(
  p: RenderPlatform,
  channelId: number,
  blocks: readonly MessageBlock[],
  urls: Urls,
) {
  const message = await sample(p, channelId, blocks, urls)
  return {
    text: telegramLook(message),
    footer: message.footer,
    image: message.image,
    buttons: message.buttons.map(({ label }) => label),
    problem: telegramProblem(message),
    approval: null,
  }
}

/** Why these messages cannot go out, in words for the admin; null when they can. */
export async function telegramBlocker(
  p: RenderPlatform,
  channelId: number,
  messages: readonly (readonly MessageBlock[])[],
  urls: Urls = {},
): Promise<string | null> {
  if (!(await telegramRow(p, channelId))) return "Connect Telegram first"
  if (!(await shopLink(p, urls, channelId, "/")))
    return "The shop has no web address yet, so the links would not work"
  for (const blocks of messages) {
    const problem = telegramProblem(await sample(p, channelId, blocks, urls))
    if (problem) return problem
  }
  return null
}

/** One message to the Telegram of the admin, to see how it looks. */
export async function sendTelegramTest(
  p: RenderPlatform,
  channelId: number,
  blocks: readonly MessageBlock[],
  urls: Urls,
): Promise<{ status: "sent" | "failed"; error?: string }> {
  const blocker = await telegramBlocker(p, channelId, [blocks], urls)
  if (blocker) throw new TelegramError("INVALID_STATE", blocker)
  const bot = await telegramBot(p, channelId)
  if (!bot.testChat)
    throw new TelegramError("INVALID_STATE", "choose who gets the tests under Settings → Telegram")
  try {
    await deliver(p, bot, bot.testChat, await sample(p, channelId, blocks, urls))
    return { status: "sent" }
  } catch (error) {
    return { status: "failed", error: safeError(error, [bot.testChat]) }
  }
}
