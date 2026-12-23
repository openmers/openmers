import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { productVariants } from "./catalog-products"
import { createdAt, publicId, updatedAt } from "./columns"
import { stockLocations } from "./stock"

/** Who the shop buys its goods from. */
export const suppliers = sqliteTable(
  "suppliers",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    name: text("name").notNull(),
    contactName: text("contact_name"),
    email: text("email"),
    phone: text("phone"),
    address: text("address"),
    note: text("note"),
    version: integer("version").notNull().default(0),
    // the row stays for past purchase orders
    deletedAt: integer("deleted_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("suppliers_public_id_uq").on(t.publicId)],
)

export const stockOrderKinds = ["transfer", "purchase"] as const
export const stockOrderStatuses = ["draft", "open", "closed", "cancelled"] as const

/** Goods on their way to a warehouse: from another one (`transfer`) or a supplier (`purchase`). */
export const stockOrders = sqliteTable(
  "stock_orders",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    kind: text("kind", { enum: stockOrderKinds }).notNull(),
    // counts up per kind; shown as TR-1, PO-1
    seq: integer("seq").notNull(),
    // open: a transfer has left its source, a purchase is placed with the supplier
    status: text("status", { enum: stockOrderStatuses }).notNull().default("draft"),
    sourceLocationId: integer("source_location_id").references(() => stockLocations.id),
    supplierId: integer("supplier_id").references(() => suppliers.id),
    locationId: integer("location_id")
      .notNull()
      .references(() => stockLocations.id),
    // of the unit costs
    currency: text("currency"),
    reference: text("reference"),
    note: text("note"),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    expectedAt: integer("expected_at"),
    sentAt: integer("sent_at"),
    finishedAt: integer("finished_at"),
    version: integer("version").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("stock_orders_public_id_uq").on(t.publicId),
    uniqueIndex("stock_orders_seq_uq").on(t.kind, t.seq),
    index("stock_orders_status_idx").on(t.kind, t.status),
    check("stock_orders_kind_ck", sql`${t.kind} IN ('transfer', 'purchase')`),
    check("stock_orders_status_ck", sql`${t.status} IN ('draft', 'open', 'closed', 'cancelled')`),
    check(
      "stock_orders_source_ck",
      sql`(${t.kind} = 'transfer') = (${t.sourceLocationId} IS NOT NULL)`,
    ),
  ],
)

export const stockOrderItems = sqliteTable(
  "stock_order_items",
  {
    id: integer("id").primaryKey(),
    stockOrderId: integer("stock_order_id")
      .notNull()
      .references(() => stockOrders.id),
    variantId: integer("variant_id")
      .notNull()
      .references(() => productVariants.id),
    quantity: integer("quantity").notNull(),
    received: integer("received").notNull().default(0),
    // arrived but not taken into stock
    rejected: integer("rejected").notNull().default(0),
    unitCost: integer("unit_cost"),
  },
  (t) => [
    uniqueIndex("stock_order_items_variant_uq").on(t.stockOrderId, t.variantId),
    index("stock_order_items_variant_idx").on(t.variantId),
    check(
      "stock_order_items_counts_ck",
      sql`${t.quantity} > 0 AND ${t.received} >= 0 AND ${t.rejected} >= 0
        AND ${t.received} + ${t.rejected} <= ${t.quantity}`,
    ),
  ],
)
