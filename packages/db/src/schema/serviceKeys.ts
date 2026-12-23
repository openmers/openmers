import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { createdAt, updatedAt } from "./columns"

/**
 * Keys of outside services the shop talks to (07-istemciler/09, 1134). The value is in `secrets`, sealed to
 * the hosts below: a changed list cannot open it.
 */
export const serviceKeys = sqliteTable(
  "service_keys",
  {
    id: integer("id").primaryKey(),
    /** As written in a request: `{{RELOOP_API_KEY}}`. */
    name: text("name").notNull(),
    hosts: text("hosts", { mode: "json" }).$type<string[]>().notNull(),
    /** Last characters of the value, to tell two keys apart. */
    ending: text("ending").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("service_keys_name_uq").on(t.name)],
)
