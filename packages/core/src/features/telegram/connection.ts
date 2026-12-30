import { telegramBots, telegramChats } from "@openmers/db"
import { eq } from "drizzle-orm"
import { auditActorOf } from "../customers/account/auditActor"
import { setSecret } from "../secrets"
import {
  forgetSecret,
  listenTelegram,
  secretOf,
  telegramAudit,
  telegramBot,
  telegramRow,
} from "./bot"
import { telegram } from "./client"
import { type TelegramStatus, telegramStatus } from "./status"
import { type TelegramCtx, TelegramError } from "./types"

/** Keeps the key of the owner's bot once Telegram took it. */
export async function connectTelegram(
  ctx: TelegramCtx,
  input: { token: string; shopUrl: string | null },
): Promise<TelegramStatus> {
  const { platform: p, channelId, now } = ctx
  if (await telegramRow(p, channelId))
    throw new TelegramError("INVALID_STATE", "disconnect the other Telegram bot first")
  const token = input.token.trim()
  if (!/^\d{5,20}:[\w-]{30,100}$/.test(token))
    throw new TelegramError("INVALID_INPUT", "a bot key looks like 123456789:AAE…")
  const me = await telegram(p, token, (api) => api.getMe())
  const botId = String(me.id)
  const [taken] = await p.db
    .select({ channelId: telegramBots.channelId })
    .from(telegramBots)
    .where(eq(telegramBots.botId, botId))
    .limit(1)
  if (taken)
    throw new TelegramError("INVALID_STATE", "this bot already writes for another sales channel")
  await listenTelegram(p, { token, channelId, shopUrl: input.shopUrl })
  const username = me.username ?? ""
  await setSecret(p, secretOf(channelId), token, now, auditActorOf(ctx.actor))
  await p.atomic([
    p.db
      .insert(telegramBots)
      .values({ channelId, botId, username, name: me.first_name, createdAt: now, updatedAt: now })
      .toSQL(),
    telegramAudit(ctx, "connect", { username }),
  ])
  return telegramStatus(p, channelId, now)
}

/** Forgets the bot, its key and who got the orders: they start the next bot anew. */
export async function disconnectTelegram(ctx: TelegramCtx): Promise<void> {
  const { platform: p, channelId } = ctx
  const row = await telegramRow(p, channelId)
  if (!row) return
  // A key that was taken back at Telegram must not keep the bot here.
  await telegramBot(p, channelId)
    .then(({ token }) => telegram(p, token, (api) => api.deleteWebhook()))
    .catch((error: Error) => console.warn(`[telegram] still reports: ${error.message}`))
  await p.atomic([
    p.db.delete(telegramChats).where(eq(telegramChats.channelId, channelId)).toSQL(),
    p.db.delete(telegramBots).where(eq(telegramBots.channelId, channelId)).toSQL(),
    forgetSecret(p, channelId),
    telegramAudit(ctx, "disconnect", { username: row.username }),
  ])
}
