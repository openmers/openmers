import { sql } from "drizzle-orm"
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"
import { orders } from "./orders"

/** What a shop shows to sell more, such as an announcement banner; `kind` says how to read `config`. */
export const offers = sqliteTable(
  "offers",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    // no check: later versions add kinds
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    // draft: never was live; with `active` the dates decide
    state: text("state", { enum: ["draft", "active", "paused"] })
      .notNull()
      .default("draft"),
    startsAt: integer("starts_at"),
    endsAt: integer("ends_at"),
    config: text("config", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    audience: text("audience", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    /** Public ids of the promotions that give its discounts. */
    promotions: text("promotions", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("offers_public_id_uq").on(t.publicId),
    index("offers_channel_idx").on(t.channelId, t.state, t.kind),
    check("offers_name_ck", sql`length(${t.name}) > 0`),
    check("offers_state_ck", sql`${t.state} IN ('draft', 'active', 'paused')`),
    check(
      "offers_window_ck",
      sql`${t.startsAt} IS NULL OR ${t.endsAt} IS NULL OR ${t.startsAt} < ${t.endsAt}`,
    ),
  ],
)

/** How often each was seen, clicked and closed on a day; nothing about the visitor. */
export const offerStats = sqliteTable(
  "offer_stats",
  {
    offerId: integer("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    // YYYY-MM-DD, UTC
    day: text("day").notNull(),
    event: text("event").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.offerId, t.day, t.event] }),
    check("offer_stats_count_ck", sql`${t.count} >= 0`),
  ],
)

/** Who left an e-mail address in a pop-up, and what they got for it: once per address. */
export const offerSignups = sqliteTable(
  "offer_signups",
  {
    id: integer("id").primaryKey(),
    offerId: integer("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    // normalized
    email: text("email").notNull(),
    // slice of a wheel
    prize: integer("prize"),
    code: text("code"),
    expiresAt: integer("expires_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("offer_signups_email_uq").on(t.offerId, t.email),
    index("offer_signups_who_idx").on(t.email),
  ],
)

/** What a buyer said to each product offered after an order; the order's own row says who it was. */
export const offerAnswers = sqliteTable(
  "offer_answers",
  {
    offerId: integer("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    // its place in the settings
    step: integer("step").notNull(),
    accepted: integer("accepted", { mode: "boolean" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.offerId, t.orderId, t.step] }),
    index("offer_answers_order_idx").on(t.orderId),
  ],
)
