import { orders, telegramOrderChats } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import type { Db, Platform } from "../../platform"
import { telegramChat, withdrawTelegramStatement } from "../customers"
import { telegramBot, telegramRow } from "./connection"
import { OWN, startLink } from "./links"
import type { TelegramPlatform } from "./types"

/** Checkout consent code (`shop.checkout.reserve` `consents[]`): order messages on Telegram too. */
export const ORDER_TELEGRAM_CONSENT = "order_telegram"

/** The buyer ticked the box at the checkout. */
const wanted = sql<number>`EXISTS (SELECT 1 FROM "checkout_reservations" r
  WHERE r."id" = "orders"."reservation_id"
    AND json_extract(r."snapshot", ${`$.consents.${ORDER_TELEGRAM_CONSENT}`}) IS NOT NULL)`

/**
 * Chat for the messages of an order. Whoever pressed Start on its page gets them; else, when the
 * buyer ticked the box, the chat the same customer used before, signed in to the shop.
 */
export async function orderChat(
  p: Pick<Platform, "db">,
  channelId: number,
  orderPublicId: string,
): Promise<{ chatId: string | null; wanted: boolean } | null> {
  const bot = await telegramRow(p, channelId)
  if (!bot) return null
  const [row] = await p.db
    .select({
      wanted,
      own: sql<string | null>`(SELECT c."chat_id" FROM "telegram_order_chats" c
        WHERE c."order_id" = "orders"."id" AND c."bot_id" = ${bot.botId})`,
      known: sql<string | null>`coalesce((SELECT c."chat_id" FROM "telegram_order_chats" c
        WHERE c."customer_id" = "orders"."customer_id" AND c."bot_id" = ${bot.botId}
        ORDER BY c."id" DESC LIMIT 1),
        (SELECT ${telegramChat(channelId)} FROM "customers"
          WHERE "customers"."id" = "orders"."customer_id"))`,
    })
    .from(orders)
    .where(and(eq(orders.publicId, orderPublicId), eq(orders.channelId, channelId)))
    .limit(1)
  if (!row) return null
  const asked = Boolean(row.wanted)
  return { chatId: row.own ?? (asked ? row.known : null), wanted: asked }
}

/** What the page of an order says about Telegram; `null` when the buyer did not ask for it. */
export async function orderTelegram(
  p: Pick<TelegramPlatform, "db" | "secrets">,
  input: { channelId: number; orderPublicId: string; signedIn: boolean; now: number },
): Promise<{ on: boolean; url: string } | null> {
  const { channelId, orderPublicId, signedIn, now } = input
  const chat = await orderChat(p, channelId, orderPublicId)
  if (!chat || !(chat.wanted || chat.chatId)) return null
  const who = `${signedIn ? OWN : ""}${orderPublicId}`
  const url = await startLink(await telegramBot(p, channelId), who, now)
  return { on: chat.chatId !== null, url }
}

/** The order a `/start` is about; `own`: its buyer was signed in. */
export async function startedOrder(p: Pick<Platform, "db">, channelId: number, who: string) {
  const own = who.startsWith(OWN)
  const [order] = await p.db
    .select({
      id: orders.id,
      publicId: orders.publicId,
      number: orders.number,
      customerId: orders.customerId,
      lang: orders.lang,
    })
    .from(orders)
    .where(
      and(eq(orders.publicId, own ? who.slice(OWN.length) : who), eq(orders.channelId, channelId)),
    )
    .limit(1)
  return order ? { ...order, own } : null
}

export function keepOrderChatStatement(
  db: Db,
  input: { orderId: number; customerId: number | null; botId: string; chatId: string },
  now: number,
) {
  const { customerId, chatId } = input
  return db
    .insert(telegramOrderChats)
    .values({ ...input, createdAt: now })
    .onConflictDoUpdate({
      target: [telegramOrderChats.orderId, telegramOrderChats.botId],
      set: { customerId, chatId, createdAt: now },
    })
    .toSQL()
}

/** Whoever wrote STOP or blocked the bot hears nothing more, about orders either. */
export const forgetChatStatements = (db: Db, botId: string, chatId: string, now: number) => [
  withdrawTelegramStatement(botId, chatId, now),
  db
    .delete(telegramOrderChats)
    .where(and(eq(telegramOrderChats.botId, botId), eq(telegramOrderChats.chatId, chatId)))
    .toSQL(),
]
