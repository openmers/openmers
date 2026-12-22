import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"
import { carts } from "./cart"

/**
 * One-time code sent to the buyer's phone before an order paid at the door. One row per cart: a new
 * code replaces the old one, while `sends` keeps counting, so changing the number gives no free tries.
 */
export const phoneCodes = sqliteTable(
  "phone_codes",
  {
    cartId: integer("cart_id")
      .primaryKey()
      .references(() => carts.id, { onDelete: "cascade" }),
    phone: text("phone").notNull(),
    /** SHA-256 of cart id and code. */
    codeHash: text("code_hash").notNull(),
    sentAt: integer("sent_at").notNull(),
    sends: integer("sends").notNull(),
    attempts: integer("attempts").notNull(),
    verifiedAt: integer("verified_at"),
  },
  (t) => [
    index("phone_codes_sent_at_idx").on(t.sentAt),
    index("phone_codes_phone_idx").on(t.phone),
  ],
)
