import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { adminUsers } from "./admin-auth"
import { createdAt, publicId } from "./columns"

/** A person's own way of looking at an admin list: its filters and hidden columns under a name. */
export const savedViews = sqliteTable(
  "saved_views",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    adminId: integer("admin_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    // the list it belongs to: products, orders, customers, stock
    screen: text("screen").notNull(),
    name: text("name").notNull(),
    filters: text("filters", { mode: "json" }).$type<Record<string, string>>().notNull(),
    hidden: text("hidden", { mode: "json" }).$type<string[]>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("saved_views_public_id_uq").on(t.publicId),
    index("saved_views_admin_idx").on(t.adminId, t.screen),
  ],
)
