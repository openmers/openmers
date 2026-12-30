import { telegramChats } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, sqlStatement } from "../../platform"

const chatIs = (channelId: number, chatId: string) =>
  and(eq(telegramChats.channelId, channelId), eq(telegramChats.chatId, chatId))

/** Who wrote STOP, blocked the bot or took it out of the group gets no more orders. */
export const leaveStatement = (db: Db, channelId: number, chatId: string): AtomicStatement =>
  db.delete(telegramChats).where(chatIs(channelId, chatId)).toSQL()

/** Telegram gives a group another number when it grows. */
export const movedStatements = (
  db: Db,
  channelId: number,
  from: string,
  to: string,
): AtomicStatement[] => [
  sqlStatement(sql`UPDATE OR IGNORE "telegram_chats" SET "chat_id" = ${to}
    WHERE "channel_id" = ${channelId} AND "chat_id" = ${from}`),
  // Left over only when the new number was known already.
  leaveStatement(db, channelId, from),
]
