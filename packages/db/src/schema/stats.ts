import { sql } from "drizzle-orm"
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"
import { productVariants } from "./catalog-products"
import { channels } from "./channels"

// 05-ticaret/16-raporlama.md section 2: daily report summaries, money in integer minor units,
// no personal data. Deltas are applied from outbox events; `stats_applied_events` makes the
// consumer idempotent (event public id) and is written in the same atomic() as the deltas.

export const statsDailySales = sqliteTable(
  "stats_daily_sales",
  {
    // `YYYY-MM-DD` in the channel's IANA time zone (core lib/channelDay).
    day: text("day").notNull(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    currency: text("currency").notNull(),
    orderCount: integer("order_count").notNull().default(0),
    gross: integer("gross").notNull().default(0),
    discount: integer("discount").notNull().default(0),
    net: integer("net").notNull().default(0),
    tax: integer("tax").notNull().default(0),
    shipping: integer("shipping").notNull().default(0),
    refundedAmount: integer("refunded_amount").notNull().default(0),
    refundCount: integer("refund_count").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.channelId, t.currency] }),
    index("stats_daily_sales_channel_day_idx").on(t.channelId, t.day),
    check("stats_daily_sales_day_ck", sql`length(${t.day}) = 10`),
    check("stats_daily_sales_currency_ck", sql`length(${t.currency}) = 3`),
  ],
)

export const statsDailyProducts = sqliteTable(
  "stats_daily_products",
  {
    day: text("day").notNull(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    currency: text("currency").notNull(),
    variantId: integer("variant_id")
      .notNull()
      .references(() => productVariants.id),
    quantity: integer("quantity").notNull().default(0),
    netAmount: integer("net_amount").notNull().default(0),
    refundedQuantity: integer("refunded_quantity").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.channelId, t.currency, t.variantId] }),
    index("stats_daily_products_channel_day_idx").on(t.channelId, t.day),
    check("stats_daily_products_day_ck", sql`length(${t.day}) = 10`),
    check("stats_daily_products_currency_ck", sql`length(${t.currency}) = 3`),
  ],
)

export const statsAppliedEvents = sqliteTable("stats_applied_events", {
  // `outbox.public_id` of the delivered event.
  eventPublicId: text("event_public_id").primaryKey(),
})

// One row per visitor and day. `visitor` is a hash under that day's random salt; the salt is deleted
// afterwards, so nobody can tell who it was or that the same person came back. No cookie is set.
export const visits = sqliteTable(
  "visits",
  {
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    day: text("day").notNull(),
    visitor: text("visitor").notNull(),
    // furthest step of the day: 0 any page, 1 product, 2 cart, 3 checkout, 4 order
    step: integer("step").notNull().default(0),
    pageViews: integer("page_views").notNull().default(1),
    // page open last, without its query
    path: text("path").notNull(),
    // campaign source or the site the visitor came from; empty = direct
    source: text("source").notNull().default(""),
    // name in the campaign link the visitor followed; empty = none
    campaign: text("campaign").notNull().default(""),
    country: text("country"),
    device: text("device", { enum: ["desktop", "mobile"] }).notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.channelId, t.day, t.visitor] }),
    index("visits_channel_seen_idx").on(t.channelId, t.lastSeenAt),
    check("visits_step_ck", sql`${t.step} BETWEEN 0 AND 4`),
  ],
)

// what visitors typed in the shop's search, counted per day; no visitor is kept with it
export const searchTerms = sqliteTable(
  "search_terms",
  {
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    day: text("day").notNull(),
    term: text("term").notNull(),
    searches: integer("searches").notNull().default(1),
    // searches of the day that found nothing
    misses: integer("misses").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.channelId, t.day, t.term] })],
)

export const visitSalts = sqliteTable("visit_salts", {
  day: text("day").primaryKey(),
  salt: text("salt").notNull(),
})
