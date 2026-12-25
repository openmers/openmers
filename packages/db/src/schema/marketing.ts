import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"
import { orders } from "./orders"

/** One short link of a campaign: `/s/<code>` leads to `path`; `source` says where it was shared. */
export type MarketingLink = { code: string; path: string; source: string }

/** A named piece of marketing whose visitors and orders are counted by the `utm_campaign` they came with. */
export const marketingCampaigns = sqliteTable(
  "marketing_campaigns",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    name: text("name").notNull(),
    // `utm_campaign` its links carry; never changes, or what was counted would be lost
    code: text("code").notNull(),
    // other `utm_campaign` names counted for it
    also: text("also", { mode: "json" }).$type<string[]>().notNull(),
    links: text("links", { mode: "json" }).$type<MarketingLink[]>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("marketing_campaigns_public_id_uq").on(t.publicId),
    uniqueIndex("marketing_campaigns_code_uq").on(t.channelId, t.code),
  ],
)

/** Where the buyer of an order had come from that day; copied from their visit, empty = direct. */
export const orderSources = sqliteTable("order_sources", {
  orderId: integer("order_id")
    .primaryKey()
    .references(() => orders.id, { onDelete: "cascade" }),
  source: text("source").notNull(),
  campaign: text("campaign").notNull(),
})
