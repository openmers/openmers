import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { createdAt, publicId, updatedAt } from "./columns"

// Custom fields a shop defines in its settings. The values live in the `custom_fields` JSON of the
// record itself, under `key`; a deleted definition leaves them stored but unnamed.
export const fieldDefinitions = sqliteTable(
  "field_definitions",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    // `product`, `variant`, ...: the kind of record the field belongs to
    entity: text("entity").notNull(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    type: text("type").notNull(),
    list: integer("list", { mode: "boolean" }).notNull().default(false),
    // the value is kept per language
    translated: integer("translated", { mode: "boolean" }).notNull().default(false),
    rules: text("rules", { mode: "json" })
      .$type<{
        min?: number
        max?: number
        choices?: string[]
        to?: string
        measure?: string
        files?: "image" | "video"
        pattern?: string
        precision?: number
        domains?: string[]
        fewest?: number
        most?: number
        // products and variants: usable in the product list, in collections, and for which categories
        filter?: boolean
        condition?: boolean
        categories?: string[]
      }>()
      .notNull(),
    // shown in the shop, under `labels[lang]` when there is one
    public: integer("public", { mode: "boolean" }).notNull().default(false),
    labels: text("labels", { mode: "json" }).$type<Record<string, string>>().notNull(),
    position: integer("position").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("field_definitions_public_id_uq").on(t.publicId),
    uniqueIndex("field_definitions_entity_key_uq").on(t.entity, t.key),
    index("field_definitions_entity_position_idx").on(t.entity, t.position),
  ],
)
