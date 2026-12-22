import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"
import { createdAt } from "./columns"
import { orders } from "./orders"

/**
 * The sales agreement as the buyer accepted it: written once per order and never rendered again, so
 * a later edit of the legal page or the order cannot change it. Other printouts are in `documents`.
 */
export const orderAgreements = sqliteTable("order_agreements", {
  orderId: integer("order_id")
    .primaryKey()
    .references(() => orders.id),
  contentHash: text("content_hash").notNull(),
  storageKey: text("storage_key").notNull(),
  createdAt: createdAt(),
})
