import { channels, customers, secrets, telegramBots, telegramSends } from "@openmers/db"
import { and, desc, eq, gt, sql } from "drizzle-orm"
import { hmacHex } from "../apps"
import { auditStatement } from "../audit"
import { agreedToTelegram } from "../customers"
import { auditActorOf } from "../customers/account/auditActor"
import { type SecretRef, setSecret, useSecret } from "../secrets"
import { telegram } from "./client"
import { startLink, TESTER } from "./links"
import { type TelegramCtx, TelegramError, type TelegramPlatform } from "./types"

export const TELEGRAM_HOOK_PATH = "/hooks/telegram/"

const TOKEN = "telegram.token"
const DAY_MS = 86_400_000
const secretOf = (channelId: number): SecretRef => ({
  scope: "channel",
  scopeId: channelId,
  key: TOKEN,
})

export type TelegramStatus = {
  /** error: Telegram does not take the key any more, or cannot be reached. */
  state: "off" | "on" | "error"
  username: string | null
  name: string | null
  /** Customers who get messages now. */
  subscribers: number
  /** Whose Telegram gets the new orders and the tests. */
  tester: string | null
  /** Makes whoever opens it the one who gets the new orders and the tests. */
  testUrl: string | null
  problem: string | null
  /** Why the last message that did not arrive today failed. */
  failure: string | null
}

const OFF: TelegramStatus = {
  state: "off",
  username: null,
  name: null,
  subscribers: 0,
  tester: null,
  testUrl: null,
  problem: null,
  failure: null,
}

export async function telegramRow(p: Pick<TelegramPlatform, "db">, channelId: number) {
  const [row] = await p.db
    .select()
    .from(telegramBots)
    .where(eq(telegramBots.channelId, channelId))
    .limit(1)
  return row ?? null
}

/** Whether the shop has a bot to write from; says nothing about Telegram answering now. */
export const hasTelegramBot = async (p: Pick<TelegramPlatform, "db">, channelId: number) =>
  (await telegramRow(p, channelId)) !== null

/** The bot of a shop with the key that is in the vault. */
export async function telegramBot(p: Pick<TelegramPlatform, "db" | "secrets">, channelId: number) {
  const row = await telegramRow(p, channelId)
  if (!row) throw new TelegramError("INVALID_STATE", "Connect Telegram first")
  return { ...row, token: await useSecret(p, secretOf(channelId), (value) => value) }
}

/** Address a signed-in customer opens to get messages; null while the shop has no bot. */
export async function telegramStartUrl(
  p: Pick<TelegramPlatform, "db" | "secrets">,
  channelId: number,
  customerPublicId: string,
  now: number,
): Promise<string | null> {
  if (!(await hasTelegramBot(p, channelId))) return null
  return startLink(await telegramBot(p, channelId), customerPublicId, now)
}

/** What Telegram sends along with every report, so nobody else can write one. */
export const hookSecret = (token: string) => hmacHex(token, "hook")

const audit = (ctx: TelegramCtx, action: string, username: string) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action: `telegram:${action}`,
      entityType: "telegram",
      entityPublicId: String(ctx.channelId),
      channelId: ctx.channelId,
      after: { username },
      requestId: ctx.requestId,
    },
    ctx.now,
  )

async function hookPath(p: Pick<TelegramPlatform, "db">, channelId: number) {
  const [channel] = await p.db
    .select({ publicId: channels.publicId })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  if (!channel) throw new TelegramError("NOT_FOUND", "sales channel not found")
  return TELEGRAM_HOOK_PATH + channel.publicId
}

/** Keeps the key of the owner's bot once Telegram took it and reports to this shop. */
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
  if (!input.shopUrl)
    throw new TelegramError(
      "INVALID_STATE",
      "The shop has no web address yet, so the links would not work",
    )
  const url = new URL(await hookPath(p, channelId), input.shopUrl).toString()
  const me = await telegram(p, token, (api) => api.getMe())
  const botId = String(me.id)
  const [taken] = await p.db
    .select({ channelId: telegramBots.channelId })
    .from(telegramBots)
    .where(eq(telegramBots.botId, botId))
    .limit(1)
  if (taken)
    throw new TelegramError("INVALID_STATE", "this bot already writes for another sales channel")
  const secret_token = await hookSecret(token)
  await telegram(p, token, (api) =>
    api.setWebhook({
      url,
      secret_token,
      allowed_updates: ["message", "my_chat_member"],
      drop_pending_updates: true,
    }),
  )
  const username = me.username ?? ""
  await setSecret(p, secretOf(channelId), token, now, auditActorOf(ctx.actor))
  await p.atomic([
    p.db
      .insert(telegramBots)
      .values({ channelId, botId, username, name: me.first_name, createdAt: now, updatedAt: now })
      .toSQL(),
    audit(ctx, "connect", username),
  ])
  return telegramStatus(p, channelId, now)
}

/** Asks Telegram whether the bot still works for us. */
export async function telegramStatus(
  p: TelegramPlatform,
  channelId: number,
  now: number,
): Promise<TelegramStatus> {
  const row = await telegramRow(p, channelId)
  if (!row) return OFF
  const [[failed], [reached]] = await Promise.all([
    p.db
      .select({ error: telegramSends.error })
      .from(telegramSends)
      .where(
        and(
          eq(telegramSends.channelId, channelId),
          eq(telegramSends.status, "failed"),
          gt(telegramSends.createdAt, now - DAY_MS),
        ),
      )
      .orderBy(desc(telegramSends.createdAt), desc(telegramSends.id))
      .limit(1),
    p.db
      .select({ count: sql<number>`count(*)` })
      .from(customers)
      .where(and(eq(customers.state, "active"), agreedToTelegram(channelId))),
  ])
  const base = {
    ...OFF,
    username: row.username,
    name: row.name,
    subscribers: Number(reached?.count ?? 0),
    tester: row.testName,
    failure: failed?.error ?? null,
  }
  try {
    const bot = await telegramBot(p, channelId)
    const testUrl = await startLink(bot, TESTER, now)
    const { url = "" } = await telegram(p, bot.token, (api) => api.getWebhookInfo())
    if (!url.endsWith(await hookPath(p, channelId)))
      throw new TelegramError("INVALID_STATE", "another program took this bot over")
    return { ...base, state: "on", testUrl }
  } catch (error) {
    return { ...base, state: "error", problem: (error as Error).message }
  }
}

/** Forgets the bot and its key. What customers said stays, should the same bot come back. */
export async function disconnectTelegram(ctx: TelegramCtx): Promise<void> {
  const { platform: p, channelId } = ctx
  const row = await telegramRow(p, channelId)
  if (!row) return
  // A key that was taken back at Telegram must not keep the bot here.
  await telegramBot(p, channelId)
    .then(({ token }) => telegram(p, token, (api) => api.deleteWebhook()))
    .catch((error: Error) => console.warn(`[telegram] still reports: ${error.message}`))
  await p.atomic([
    p.db.delete(telegramBots).where(eq(telegramBots.channelId, channelId)).toSQL(),
    p.db
      .delete(secrets)
      .where(
        and(eq(secrets.scope, "channel"), eq(secrets.scopeId, channelId), eq(secrets.key, TOKEN)),
      )
      .toSQL(),
    audit(ctx, "disconnect", row.username),
  ])
}
