import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { carts } from "./cart"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"
import { returns } from "./fulfillment"

/** An order being prepared in the admin. What it holds is its cart; the order comes from that cart. */
export const draftOrders = sqliteTable(
  "draft_orders",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    // counts up over all channels; shown as D-1
    seq: integer("seq").notNull(),
    cartId: integer("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    // the replacement for what this return brings back; such a return is not refunded
    returnId: integer("return_id").references(() => returns.id, { onDelete: "set null" }),
    // for the shop only
    note: text("note"),
    // when the payment link was last e-mailed
    sentAt: integer("sent_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("draft_orders_public_id_uq").on(t.publicId),
    uniqueIndex("draft_orders_seq_uq").on(t.seq),
    uniqueIndex("draft_orders_cart_uq").on(t.cartId),
    // empty values never clash
    uniqueIndex("draft_orders_return_uq").on(t.returnId),
    index("draft_orders_channel_idx").on(t.channelId, t.seq),
  ],
)
