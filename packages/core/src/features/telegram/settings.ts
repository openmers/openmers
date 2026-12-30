import { telegramBots, telegramChats } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import { shopScene } from "../messages"
import { listenTelegram, telegramAudit, telegramBot, telegramChatsOf } from "./bot"
import { telegramMarkup } from "./markup"
import { sampleValues } from "./orderValues"
import { sendTelegram } from "./send"
import { type TelegramStatus, telegramStatus } from "./status"
import { defaultTemplate, fillTemplate } from "./template"
import { type TelegramCtx, TelegramError } from "./types"

/** Changes the message about a new order; what is left out stays. */
export async function updateTelegram(
  ctx: TelegramCtx,
  input: { template?: string; orderButtons?: boolean; shopUrl: string | null },
): Promise<TelegramStatus> {
  const { platform: p, channelId, now } = ctx
  const bot = await telegramBot(p, channelId)
  const { orderButtons, shopUrl } = input
  // Telegram has to tell us who pressed one, and a bot connected earlier may not report that yet.
  if (orderButtons && !bot.orderButtons) {
    if (!(await listenTelegram(p, { token: bot.token, channelId, shopUrl })))
      throw new TelegramError(
        "INVALID_STATE",
        "Buttons need a shop with a public address that starts with https",
      )
  }
  const { lang } = await shopScene(p, channelId, null)
  const written = input.template === undefined ? undefined : telegramMarkup(input.template)
  // The standard one is not kept, so it follows the language of the shop.
  const template =
    written === undefined
      ? bot.template
      : written === defaultTemplate(localeOf(lang))
        ? null
        : written || null
  const after = { template, orderButtons: orderButtons ?? bot.orderButtons }
  await p.atomic([
    p.db
      .update(telegramBots)
      .set({ ...after, updatedAt: now })
      .where(eq(telegramBots.channelId, channelId))
      .toSQL(),
    telegramAudit(ctx, "update", after),
  ])
  return telegramStatus(p, channelId, now)
}

/** One person or group gets no more orders. */
export async function removeTelegramChat(ctx: TelegramCtx, id: number): Promise<void> {
  const { platform: p, channelId } = ctx
  const mine = and(eq(telegramChats.id, id), eq(telegramChats.channelId, channelId))
  const [chat] = await p.db.select().from(telegramChats).where(mine).limit(1)
  if (!chat) return
  await p.atomic([
    p.db.delete(telegramChats).where(mine).toSQL(),
    telegramAudit(ctx, "remove", { name: chat.name }),
  ])
}

/** Sends a made-up order to everybody who gets the new ones, with a text that may not be saved yet. */
export async function testTelegram(ctx: TelegramCtx, input: { template?: string }): Promise<void> {
  const { platform: p, channelId } = ctx
  const bot = await telegramBot(p, channelId)
  const chats = await telegramChatsOf(p, channelId)
  if (chats.length === 0)
    throw new TelegramError("INVALID_STATE", "Choose first who gets the new orders")
  const { lang } = await shopScene(p, channelId, null)
  const locale = localeOf(lang)
  const template = input.template?.trim() || bot.template || defaultTemplate(locale)
  const html = fillTemplate(
    `${m.tg_test({}, { locale })}\n${template}`,
    await sampleValues(p, channelId),
  )
  for (const chat of chats) await sendTelegram(p, bot, chat, { html })
}
