import { sql } from "drizzle-orm"
import { check, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { channels } from "./channels"
import { createdAt, publicId, updatedAt } from "./columns"

export const documentTemplateKinds = [
  "pick_list",
  "packing_slip",
  "order_summary",
  "delivery_note",
  "custom",
] as const

/** Printed documents a channel wrote itself: its version of a built-in one, or one of its own. */
export const documentTemplates = sqliteTable(
  "document_templates",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    channelId: integer("channel_id")
      .notNull()
      .references(() => channels.id),
    kind: text("kind", { enum: documentTemplateKinds }).notNull(),
    // only for a document of its own
    name: text("name"),
    // the body with {{ variables }}; empty for a pick list
    html: text("html"),
    // columns of the pick list, in order
    fields: text("fields", { mode: "json" }).$type<string[]>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("document_templates_public_id_uq").on(t.publicId),
    uniqueIndex("document_templates_builtin_uq")
      .on(t.channelId, t.kind)
      .where(sql`${t.kind} <> 'custom'`),
    check(
      "document_templates_kind_ck",
      sql`${t.kind} IN ('pick_list', 'packing_slip', 'order_summary', 'delivery_note', 'custom')`,
    ),
    check(
      "document_templates_content_ck",
      sql`(${t.html} IS NULL) = (${t.kind} = 'pick_list') AND (${t.fields} IS NULL) = (${t.kind} <> 'pick_list')`,
    ),
    check("document_templates_name_ck", sql`(${t.name} IS NULL) = (${t.kind} <> 'custom')`),
  ],
)
