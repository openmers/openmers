import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, updatedAt } from "./columns"
import { customers } from "./customers"
import { orders } from "./orders"

// The bot a shop writes from; its key is in the vault.
export const telegramBots = sqliteTable(
  "telegram_bots",
  {
    channelId: integer("channel_id")
      .primaryKey()
      .references(() => channels.id),
    botId: text("bot_id").notNull(),
    /** Without the `@`. */
    username: text("username").notNull(),
    name: text("name").notNull(),
    /** The message about a new order as the owner wrote it; empty = ours. */
    template: text("template"),
    /** Whether that message has buttons that ship, complete or cancel the order. */
    orderButtons: integer("order_buttons", { mode: "boolean" }).notNull().default(false),
    // not written any more, see telegramChats
    testChat: text("test_chat"),
    testName: text("test_name"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // Telegram reports to one address per bot
  (t) => [uniqueIndex("telegram_bots_bot_uq").on(t.botId)],
)

// Who gets the new orders: people and groups the bot was opened in from the settings.
export const telegramChats = sqliteTable(
  "telegram_chats",
  {
    id: integer("id").primaryKey(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    chatId: text("chat_id").notNull(),
    kind: text("kind", { enum: ["person", "group"] }).notNull(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("telegram_chats_chat_uq").on(t.channelId, t.chatId)],
)

export const telegramConsentSources = ["account", "admin", "reply"] as const

// Not written any more: the bot writes only to the owner. Append-only like `consents`: whether a customer wants messages of a bot, and in which chat. The
// latest row counts. A bot writes only to those who started it, so another bot starts anew.
export const telegramConsents = sqliteTable(
  "telegram_consents",
  {
    id: integer("id").primaryKey(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    botId: text("bot_id").notNull(),
    /** Empty once the customer was erased. */
    chatId: text("chat_id").notNull(),
    granted: integer("granted", { mode: "boolean" }).notNull(),
    source: text("source", { enum: telegramConsentSources }).notNull(),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [
    index("telegram_consents_customer_idx").on(t.customerId, t.botId, t.id),
    index("telegram_consents_chat_idx").on(t.botId, t.chatId),
  ],
)

// Not written any more: order messages went to buyers here for a day, now new orders go to the owner.
export const telegramOrderChats = sqliteTable(
  "telegram_order_chats",
  {
    id: integer("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id),
    /** Set when the buyer was signed in, so it holds for their later orders too. */
    customerId: integer("customer_id").references(() => customers.id),
    botId: text("bot_id").notNull(),
    chatId: text("chat_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("telegram_order_chats_order_uq").on(t.orderId, t.botId),
    index("telegram_order_chats_customer_idx").on(t.customerId, t.botId),
    index("telegram_order_chats_chat_idx").on(t.botId, t.chatId),
  ],
)

// One row per message handed over, so a job that runs twice sends nothing twice.
export const telegramSends = sqliteTable(
  "telegram_sends",
  {
    id: integer("id").primaryKey(),
    channelId: integer("channel_id").notNull(),
    outboxPublicId: text("outbox_public_id").notNull(),
    /** blocked: the owner stopped the bot. */
    status: text("status", { enum: ["sent", "failed", "blocked"] }).notNull(),
    error: text("error"),
    // not written any more, see telegramOrderChats
    type: text("type"),
    orderPublicId: text("order_public_id"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("telegram_sends_outbox_uq").on(t.outboxPublicId),
    index("telegram_sends_channel_idx").on(t.channelId, t.createdAt),
    index("telegram_sends_order_idx").on(t.orderPublicId),
  ],
)
