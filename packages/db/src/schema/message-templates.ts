import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { messageChannels } from "./automations"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"

// Messages a shop keeps to start campaigns and automations from. Using one copies it.
export const messageTemplates = sqliteTable(
  "message_templates",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    name: text("name").notNull(),
    channel: text("channel", { enum: messageChannels }).notNull(),
    subject: text("subject").notNull().default(""),
    previewText: text("preview_text").notNull().default(""),
    /** `MessageBlock[]` of the contract. */
    blocks: text("blocks", { mode: "json" }).$type<unknown[]>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("message_templates_public_id_uq").on(t.publicId),
    index("message_templates_channel_idx").on(t.channelId, t.updatedAt),
  ],
)
