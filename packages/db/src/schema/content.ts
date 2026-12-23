import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { createdAt, publicId, updatedAt } from "./columns"

// Kinds of content a shop makes up itself (size charts, designers, ...) and their entries. The fields
// of a type are `field_definitions` rows whose `entity` is the type's public id.
export const contentTypes = sqliteTable(
  "content_types",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    handle: text("handle").notNull(),
    name: text("name").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("content_types_public_id_uq").on(t.publicId),
    uniqueIndex("content_types_handle_uq").on(t.handle),
  ],
)

export const contentEntries = sqliteTable(
  "content_entries",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    typeId: integer("type_id")
      .notNull()
      .references(() => contentTypes.id),
    handle: text("handle").notNull(),
    name: text("name").notNull(),
    status: text("status").notNull().default("draft"),
    customFields: text("custom_fields", { mode: "json" }).$type<Record<string, unknown>>(),
    version: integer("version").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("content_entries_public_id_uq").on(t.publicId),
    uniqueIndex("content_entries_type_handle_uq").on(t.typeId, t.handle),
    index("content_entries_type_created_idx").on(t.typeId, t.createdAt),
    check("content_entries_status_ck", sql`${t.status} IN ('draft', 'active')`),
  ],
)
