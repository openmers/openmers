import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, updatedAt } from "./columns"
import { customers } from "./customers"

// The number a shop writes from: a business number of the WhatsApp Cloud API. The access key and the
// app secret are in the vault.
export const whatsappAccounts = sqliteTable("whatsapp_accounts", {
  channelId: integer("channel_id")
    .primaryKey()
    .references(() => channels.id),
  /** Meta's ids of the number, of the WhatsApp Business account it belongs to and of the app. */
  phoneId: text("phone_id").notNull(),
  accountId: text("account_id").notNull(),
  appId: text("app_id").notNull(),
  /** The number as Meta writes it. */
  phone: text("phone").notNull(),
  /** Meta tells the shop about answers, so whoever writes STOP is taken off. */
  hears: integer("hears", { mode: "boolean" }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

// Texts handed in for approval. The name comes from the text, so one that changed is a new one.
export const whatsappTemplates = sqliteTable(
  "whatsapp_templates",
  {
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    name: text("name").notNull(),
    metaId: text("meta_id").notNull(),
    status: text("status", { enum: ["pending", "approved", "rejected", "paused"] }).notNull(),
    reason: text("reason"),
    createdAt: createdAt(),
    /** When Meta was asked last. */
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ name: "whatsapp_templates_pk", columns: [t.channelId, t.name] })],
)

// Former connection to a server of the owner's own; nothing reads it any more.
export const whatsappConnections = sqliteTable("whatsapp_connections", {
  channelId: integer("channel_id")
    .primaryKey()
    .references(() => channels.id),
  url: text("url").notNull(),
  sessionId: text("session_id").notNull(),
  hears: integer("hears", { mode: "boolean" }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const whatsappConsentSources = [
  "checkout",
  "account",
  "admin",
  "reply",
  "unsubscribe",
] as const
/** Ways to write to a phone number that a customer agrees to one by one. */
export const phoneConsentChannels = ["whatsapp", "sms"] as const

// Append-only like `consents`: what a customer said about marketing on WhatsApp or by SMS, and for
// which number. The latest row of each way counts.
export const whatsappConsents = sqliteTable(
  "whatsapp_consents",
  {
    id: integer("id").primaryKey(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    channel: text("channel", { enum: phoneConsentChannels }).notNull().default("whatsapp"),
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
    // Meta reports later what became of a message
    index("whatsapp_sends_provider_idx").on(t.providerId),
  ],
)
