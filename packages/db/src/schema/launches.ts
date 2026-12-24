import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"

/**
 * Promotions, price lists and theme settings that go live together at a time, and end together.
 * Promotions and price lists carry the dates themselves; the theme settings are written at the start
 * and taken back at the end by the maintenance job.
 */
export const launches = sqliteTable(
  "launches",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    name: text("name").notNull(),
    scheduled: integer("scheduled", { mode: "boolean" }).notNull().default(false),
    // empty in a draft: starts as soon as it is scheduled
    startsAt: integer("starts_at"),
    // empty: the changes stay
    endsAt: integer("ends_at"),
    // public ids
    promotions: text("promotions", { mode: "json" }).$type<string[]>().notNull(),
    priceLists: text("price_lists", { mode: "json" }).$type<string[]>().notNull(),
    /** Only the settings that change. */
    theme: text("theme", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    /** What those settings were; null = not set. */
    themeBefore: text("theme_before", { mode: "json" }).$type<Record<string, unknown>>(),
    // when the job did the start and the end
    startedAt: integer("started_at"),
    endedAt: integer("ended_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("launches_public_id_uq").on(t.publicId),
    index("launches_channel_idx").on(t.channelId, t.createdAt),
    index("launches_due_idx").on(t.scheduled, t.endedAt, t.startsAt),
    check("launches_name_ck", sql`length(${t.name}) > 0`),
    check(
      "launches_window_ck",
      sql`${t.startsAt} IS NULL OR ${t.endsAt} IS NULL OR ${t.startsAt} < ${t.endsAt}`,
    ),
    check("launches_scheduled_ck", sql`NOT ${t.scheduled} OR ${t.startsAt} IS NOT NULL`),
  ],
)
