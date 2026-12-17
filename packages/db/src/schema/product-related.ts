import { sql } from "drizzle-orm"
import { check, index, integer, primaryKey, sqliteTable } from "drizzle-orm/sqlite-core"
import { products } from "./catalog-products"

// Manual cross-sell links: one product points at up to 12 other products in display order.
export const productRelated = sqliteTable(
  "product_related",
  {
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    relatedProductId: integer("related_product_id")
      .notNull()
      .references(() => products.id),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ name: "product_related_pk", columns: [t.productId, t.relatedProductId] }),
    index("product_related_product_idx").on(t.productId, t.position),
    check("product_related_self_ck", sql`${t.productId} <> ${t.relatedProductId}`),
  ],
)
