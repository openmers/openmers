import { sql } from "drizzle-orm"
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"
import { products } from "./catalog-products"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"
import { customers } from "./customers"

/** What a customer does (or stops doing) that starts an automation for them. */
export const automationTriggers = [
  "subscribed",
  "order_placed",
  "cart_abandoned",
  "checkout_abandoned",
  "product_viewed",
  "group_joined",
  "birthday",
] as const
export const messageChannels = ["email", "whatsapp", "telegram"] as const

// Marketing messages that go out by themselves after something a customer did.
export const automations = sqliteTable(
  "automations",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    name: text("name").notNull(),
    trigger: text("trigger", { enum: automationTriggers }).notNull(),
    // `customer_groups.id` for `group_joined`; no reference, a deleted group just starts nobody
    groupId: integer("group_id"),
    // null while off; nobody whose turn came before it gets a message
    enabledAt: integer("enabled_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("automations_public_id_uq").on(t.publicId),
    index("automations_channel_idx").on(t.channelId),
  ],
)

// The messages of an automation in their order; each waits from the one before it.
export const automationMessages = sqliteTable(
  "automation_messages",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    automationId: integer("automation_id")
      .notNull()
      .references((): AnySQLiteColumn => automations.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    channel: text("channel", { enum: messageChannels }).notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    waitHours: integer("wait_hours").notNull(),
    // only when the order that started it was the customer's first, second …
    orderNumber: integer("order_number"),
    // only while the customer has not ordered since it started
    unlessOrdered: integer("unless_ordered", { mode: "boolean" }).notNull().default(false),
    subject: text("subject").notNull(),
    previewText: text("preview_text").notNull().default(""),
    blocks: text("blocks", { mode: "json" }).$type<unknown[]>().notNull(),
  },
  (t) => [
    uniqueIndex("automation_messages_public_id_uq").on(t.publicId),
    index("automation_messages_automation_idx").on(t.automationId, t.position),
    check("automation_messages_wait_ck", sql`${t.waitHours} >= 0`),
  ],
)

// One customer on their way through one automation.
export const automationRuns = sqliteTable(
  "automation_runs",
  {
    id: integer("id").primaryKey(),
    automationId: integer("automation_id")
      .notNull()
      .references(() => automations.id, { onDelete: "cascade" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    // 0: once ever. Otherwise what tells one start from another: an order's time, a cart, a year
    anchor: integer("anchor").notNull(),
    // public id of the order, cart or product it is about
    about: text("about"),
    startedAt: integer("started_at").notNull(),
    // messages already dealt with
    step: integer("step").notNull().default(0),
    // null once finished
    nextAt: integer("next_at"),
  },
  (t) => [
    uniqueIndex("automation_runs_start_uq").on(t.automationId, t.customerId, t.anchor),
    index("automation_runs_due_idx").on(t.nextAt),
    index("automation_runs_customer_idx").on(t.customerId),
  ],
)

// What was sent, for the figures of a message.
export const automationSends = sqliteTable(
  "automation_sends",
  {
    messageId: integer("message_id")
      .notNull()
      .references(() => automationMessages.id, { onDelete: "cascade" }),
    runId: integer("run_id")
      .notNull()
      .references(() => automationRuns.id, { onDelete: "cascade" }),
    sentAt: integer("sent_at").notNull(),
  },
  (t) => [
    primaryKey({ name: "automation_sends_pk", columns: [t.messageId, t.runId] }),
    index("automation_sends_sent_idx").on(t.messageId, t.sentAt),
  ],
)

// The product a signed-in customer who agreed to marketing opened last, kept for a month.
export const customerProductViews = sqliteTable(
  "customer_product_views",
  {
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    viewedAt: integer("viewed_at").notNull(),
  },
  (t) => [
    primaryKey({ name: "customer_product_views_pk", columns: [t.customerId, t.channelId] }),
    index("customer_product_views_viewed_idx").on(t.channelId, t.viewedAt),
  ],
)
