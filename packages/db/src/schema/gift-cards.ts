import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { adminUsers } from "./admin-auth"
import { channels } from "./channels"
import { createdAt, publicId } from "./columns"
import { customers } from "./customers"

// Gift cards (462): a fixed-value code. Only the SHA-256 hash of the normalized code is stored; the plain
// code is shown once at creation. Redeeming marks the row `redeemed` and grants store credit.
export const giftCardStatuses = ["active", "redeemed", "void"] as const

export const giftCards = sqliteTable(
  "gift_cards",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    codeHash: text("code_hash").notNull(),
    codeLast4: text("code_last4").notNull(),
    // minor units, positive
    amount: integer("amount").notNull(),
    currency: text("currency").notNull(),
    note: text("note"),
    status: text("status", { enum: giftCardStatuses }).notNull(),
    redeemedByCustomerId: integer("redeemed_by_customer_id").references(() => customers.id),
    redeemedAt: integer("redeemed_at"),
    expiresAt: integer("expires_at"),
    createdBy: integer("created_by")
      .notNull()
      .references(() => adminUsers.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("gift_cards_public_id_uq").on(t.publicId),
    uniqueIndex("gift_cards_code_hash_uq").on(t.codeHash),
    index("gift_cards_channel_idx").on(t.channelId, t.createdAt),
    check("gift_cards_status_ck", sql`${t.status} IN ('active', 'redeemed', 'void')`),
    check("gift_cards_amount_ck", sql`${t.amount} > 0`),
    check("gift_cards_note_ck", sql`${t.note} IS NULL OR length(${t.note}) <= 200`),
    check("gift_cards_currency_ck", sql`length(${t.currency}) = 3`),
  ],
)
