import { telegramBots } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { Db } from "../../platform"
import { withdrawTelegramStatement } from "../customers"

/** Whoever wrote STOP or blocked the bot hears nothing more; the owner no longer of new orders either. */
export const forgetChatStatements = (db: Db, botId: string, chatId: string, now: number) => [
  withdrawTelegramStatement(botId, chatId, now),
  db
    .update(telegramBots)
    .set({ testChat: null, testName: null, updatedAt: now })
    .where(and(eq(telegramBots.botId, botId), eq(telegramBots.testChat, chatId)))
    .toSQL(),
]
