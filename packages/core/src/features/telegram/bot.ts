import { channels, secrets, telegramBots, telegramChats } from "@openmers/db"
import { and, asc, eq } from "drizzle-orm"
import { hmacHex } from "../apps"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { type SecretRef, useSecret } from "../secrets"
import { telegram } from "./client"
import { type TelegramCtx, TelegramError, type TelegramPlatform } from "./types"

export const TELEGRAM_HOOK_PATH = "/hooks/telegram/"

const TOKEN = "telegram.token"
const BAD_REQUEST = 400

export const secretOf = (channelId: number): SecretRef => ({
  scope: "channel",
  scopeId: channelId,
  key: TOKEN,
})

export const forgetSecret = (p: Pick<TelegramPlatform, "db">, channelId: number) =>
  p.db
    .delete(secrets)
    .where(
      and(eq(secrets.scope, "channel"), eq(secrets.scopeId, channelId), eq(secrets.key, TOKEN)),
    )
    .toSQL()

export async function telegramRow(p: Pick<TelegramPlatform, "db">, channelId: number) {
  const [row] = await p.db
    .select()
    .from(telegramBots)
    .where(eq(telegramBots.channelId, channelId))
    .limit(1)
  return row ?? null
}

/** The bot of a shop with the key that is in the vault. */
export async function telegramBot(p: Pick<TelegramPlatform, "db" | "secrets">, channelId: number) {
  const row = await telegramRow(p, channelId)
  if (!row) throw new TelegramError("INVALID_STATE", "Connect Telegram first")
  return { ...row, token: await useSecret(p, secretOf(channelId), (value) => value) }
}

export type TelegramBot = Awaited<ReturnType<typeof telegramBot>>

/** The people and groups that get the new orders of a shop. */
export const telegramChatsOf = (p: Pick<TelegramPlatform, "db">, channelId: number) =>
  p.db
    .select()
    .from(telegramChats)
    .where(eq(telegramChats.channelId, channelId))
    .orderBy(asc(telegramChats.id))

/** What Telegram sends along with every report, so nobody else can write one. */
export const hookSecret = (token: string) => hmacHex(token, "hook")

export async function hookPath(p: Pick<TelegramPlatform, "db">, channelId: number) {
  const [channel] = await p.db
    .select({ publicId: channels.publicId })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  if (!channel) throw new TelegramError("NOT_FOUND", "sales channel not found")
  return TELEGRAM_HOOK_PATH + channel.publicId
}

/**
 * Asks Telegram to report to this shop. Answers false when it cannot: a shop on a private address
 * has nothing Telegram could reach, so it asks for the reports itself (see `telegramStatus`).
 */
export async function listenTelegram(
  p: TelegramPlatform,
  { token, channelId, shopUrl }: { token: string; channelId: number; shopUrl: string | null },
): Promise<boolean> {
  const secret_token = await hookSecret(token)
  if (shopUrl) {
    const url = new URL(await hookPath(p, channelId), shopUrl).toString()
    try {
      await telegram(p, token, (api) =>
        api.setWebhook({
          url,
          secret_token,
          allowed_updates: ["message", "my_chat_member", "callback_query"],
        }),
      )
      return true
    } catch (error) {
      if (!(error instanceof TelegramError && error.refusal === BAD_REQUEST)) throw error
    }
  }
  await telegram(p, token, (api) => api.deleteWebhook())
  return false
}

export const telegramAudit = (ctx: TelegramCtx, action: string, after: object) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action: `telegram:${action}`,
      entityType: "telegram",
      entityPublicId: String(ctx.channelId),
      channelId: ctx.channelId,
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
  )
