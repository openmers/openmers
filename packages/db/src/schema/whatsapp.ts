import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, updatedAt } from "./columns"
import { customers } from "./customers"

// The WhatsApp number a shop writes from: a session on an OpenWA server the owner runs. Its key and
// the secret of what it reports back are in the vault.
export const whatsappConnections = sqliteTable("whatsapp_connections", {
  channelId: integer("channel_id")
    .primaryKey()
    .references(() => channels.id),
  url: text("url").notNull(),
  sessionId: text("session_id").notNull(),
  /** The server tells the shop about answers, so whoever writes STOP is taken off. */
  hears: integer("hears", { mode: "boolean" }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const whatsappConsentSources = ["checkout", "account", "admin", "reply"] as const

// Append-only like `consents`: what a customer said about marketing on WhatsApp, and for which number.
// The latest row counts.
export const whatsappConsents = sqliteTable(
  "whatsapp_consents",
  {
    id: integer("id").primaryKey(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    /** E.164; empty once the customer was erased. */
    phone: text("phone").notNull(),
    granted: integer("granted", { mode: "boolean" }).notNull(),
    source: text("source", { enum: whatsappConsentSources }).notNull(),
    reason: text("reason"),
    textVersion: text("text_version"),
    createdAt: createdAt(),
  },
  (t) => [
    index("whatsapp_consents_customer_idx").on(t.customerId, t.id),
    index("whatsapp_consents_phone_idx").on(t.phone),
  ],
)

// One row per message handed over, so a job that runs twice sends nothing twice. The number is masked.
export const whatsappSends = sqliteTable(
  "whatsapp_sends",
  {
    id: integer("id").primaryKey(),
    channelId: integer("channel_id").notNull(),
    outboxPublicId: text("outbox_public_id").notNull(),
    recipient: text("recipient").notNull(),
    status: text("status", { enum: ["sent", "failed", "no_account"] }).notNull(),
    providerId: text("provider_id"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("whatsapp_sends_outbox_uq").on(t.outboxPublicId),
    index("whatsapp_sends_channel_idx").on(t.channelId, t.createdAt),
  ],
)
