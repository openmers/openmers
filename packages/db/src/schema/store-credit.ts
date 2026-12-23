import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { adminUsers } from "./admin-auth"
import { channels } from "./channels"
import { createdAt, publicId } from "./columns"
import { customers } from "./customers"
import { orders } from "./orders"

// Append-only per-customer store credit ledger. Positive amount = grant, negative = spend/adjust down.
export const storeCreditEntries = sqliteTable(
  "store_credit_entries",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    // minor units, signed
    amount: integer("amount").notNull(),
    currency: text("currency").notNull(),
    reason: text("reason").notNull(),
    orderId: integer("order_id").references(() => orders.id),
    // the shop's own app that gave it; empty for people and orders
    app: text("app"),
    createdBy: integer("created_by").references(() => adminUsers.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("store_credit_entries_public_id_uq").on(t.publicId),
    index("store_credit_entries_customer_idx").on(t.customerId, t.createdAt),
    check("store_credit_entries_amount_ck", sql`${t.amount} <> 0`),
    check("store_credit_entries_reason_ck", sql`length(${t.reason}) <= 200`),
  ],
)
