import {
  orders,
  telegramBots,
  type telegramConsentSources,
  telegramConsents,
  telegramOrderChats,
} from "@openmers/db"
import { and, desc, eq, inArray, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, type Platform, sqlStatement } from "../../../platform"
import type { CustomersCtx } from "../types"

export type TelegramConsentSource = (typeof telegramConsentSources)[number]
export type TelegramConsent = {
  granted: boolean
  source: TelegramConsentSource
  createdAt: number
}

/** What the customer said last about messages of the shop's bot; `null` when they never started it. */
export async function telegramConsent(
  p: Pick<Platform, "db">,
  channelId: number,
  customerId: number,
): Promise<(TelegramConsent & { botId: string; chatId: string }) | null> {
  const [row] = await p.db
    .select({
      granted: telegramConsents.granted,
      source: telegramConsents.source,
      createdAt: telegramConsents.createdAt,
      botId: telegramConsents.botId,
      chatId: telegramConsents.chatId,
    })
    .from(telegramConsents)
    .innerJoin(telegramBots, eq(telegramBots.botId, telegramConsents.botId))
    .where(and(eq(telegramConsents.customerId, customerId), eq(telegramBots.channelId, channelId)))
    .orderBy(desc(telegramConsents.id))
    .limit(1)
  return row ?? null
}

export type RecordTelegramInput = {
  customerId: number
  botId: string
  chatId: string
  granted: boolean
  source: TelegramConsentSource
  reason?: string | null
}

export const telegramConsentStatement = (
  db: Db,
  input: RecordTelegramInput,
  now: number,
): AtomicStatement =>
  db
    .insert(telegramConsents)
    .values({ ...input, createdAt: now })
    .toSQL()

/** The customer turns the messages off in the shop. Turning them on happens in Telegram. */
export async function stopTelegram(
  ctx: CustomersCtx,
  channelId: number,
  customerId: number,
): Promise<boolean> {
  const { platform: p, now } = ctx
  const current = await telegramConsent(p, channelId, customerId)
  if (!current?.granted) return false
  const { botId, chatId } = current
  const input = { customerId, botId, chatId, granted: false, source: "account" as const }
  await p.atomic([telegramConsentStatement(p.db, input, now)])
  return true
}

/** On `customers`: the chat with the shop's bot when their last word there was yes, else null. */
export const telegramChat = (channelId: number) =>
  sql<string | null>`(SELECT t."chat_id" FROM "telegram_consents" t
    JOIN "telegram_bots" b ON b."bot_id" = t."bot_id" AND b."channel_id" = ${channelId}
    WHERE t."customer_id" = "customers"."id" AND t."granted" = 1
      AND t."id" = (SELECT max(l."id") FROM "telegram_consents" l
        WHERE l."customer_id" = t."customer_id" AND l."bot_id" = t."bot_id"))`

export const agreedToTelegram = (channelId: number): SQL =>
  sql`${telegramChat(channelId)} IS NOT NULL`

/** Whoever uses this chat gets nothing more: they wrote STOP or blocked the bot. */
export const withdrawTelegramStatement = (botId: string, chatId: string, now: number) =>
  sqlStatement(sql`INSERT INTO "telegram_consents" ("customer_id", "bot_id", "chat_id", "granted", "source", "created_at")
    SELECT t."customer_id", t."bot_id", t."chat_id", 0, 'reply', ${now} FROM "telegram_consents" t
    WHERE t."bot_id" = ${botId} AND t."chat_id" = ${chatId} AND t."granted" = 1
      AND t."id" = (SELECT max(l."id") FROM "telegram_consents" l
        WHERE l."customer_id" = t."customer_id" AND l."bot_id" = t."bot_id")`)

/** The log stays as evidence without the chat; the chats of their orders go. */
export const telegramErasureStatements = (db: Db, customerId: number, erased: SQL) => [
  db
    .update(telegramConsents)
    .set({ chatId: "", granted: false, reason: null })
    .where(and(eq(telegramConsents.customerId, customerId), erased))
    .toSQL(),
  db
    .delete(telegramOrderChats)
    .where(
      and(
        inArray(
          telegramOrderChats.orderId,
          db.select({ id: orders.id }).from(orders).where(eq(orders.customerId, customerId)),
        ),
        erased,
      ),
    )
    .toSQL(),
]

/** Both logs become one in the order they were written, so the later word counts. */
export const telegramMergeStatements = (
  db: Db,
  { keepId, mergeId }: { keepId: number; mergeId: number },
  ok: SQL,
) => [
  db
    .update(telegramConsents)
    .set({ customerId: keepId })
    .where(and(eq(telegramConsents.customerId, mergeId), ok))
    .toSQL(),
  db
    .update(telegramOrderChats)
    .set({ customerId: keepId })
    .where(and(eq(telegramOrderChats.customerId, mergeId), ok))
    .toSQL(),
]

export const exportTelegramConsents = (db: Db, customerId: number, limit: number) =>
  db
    .select({
      chatId: telegramConsents.chatId,
      granted: telegramConsents.granted,
      source: telegramConsents.source,
      createdAt: telegramConsents.createdAt,
    })
    .from(telegramConsents)
    .where(eq(telegramConsents.customerId, customerId))
    .orderBy(desc(telegramConsents.id))
    .limit(limit)

/** Chats that get the messages of the customer's orders. */
export const exportTelegramOrderChats = (db: Db, customerId: number, limit: number) =>
  db
    .select({
      chatId: telegramOrderChats.chatId,
      order: orders.number,
      createdAt: telegramOrderChats.createdAt,
    })
    .from(telegramOrderChats)
    .innerJoin(orders, eq(orders.id, telegramOrderChats.orderId))
    .where(eq(orders.customerId, customerId))
    .orderBy(desc(telegramOrderChats.id))
    .limit(limit)
