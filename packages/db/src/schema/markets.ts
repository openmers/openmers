import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"

// Per-channel markets: a named bundle of currency and language (prices use the channel price lists).
export const markets = sqliteTable(
  "markets",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    name: text("name").notNull(),
    currency: text("currency").notNull(),
    lang: text("lang").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("markets_public_id_uq").on(t.publicId),
    uniqueIndex("markets_channel_name_uq").on(t.channelId, t.name),
    index("markets_channel_position_idx").on(t.channelId, t.position),
    check("markets_currency_ck", sql`length(${t.currency}) = 3`),
    check("markets_lang_ck", sql`length(${t.lang}) BETWEEN 2 AND 10`),
  ],
)
