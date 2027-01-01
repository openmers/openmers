import { sql } from "drizzle-orm"
import type { Db } from "../../platform"
import { listFieldDefinitions } from "./queries"
import { type FieldDefinition, type FieldEntity, FieldError } from "./types"

const TABLES: Record<string, string> = {
  product: "products",
  variant: "product_variants",
  collection: "collections",
  customer: "customers",
  order: "orders",
  company: "companies",
  page: "pages",
  post: "posts",
}

/** Refuses an `id` that another record of the same kind already has; `self` is the record being written. */
export async function assertUnique(
  db: Db,
  entity: FieldEntity,
  definitions: Iterable<FieldDefinition>,
  values: Readonly<Record<string, unknown>>,
  self = "",
): Promise<void> {
  for (const { type, key, name } of definitions) {
    const value = values[key]
    if (type !== "id" || value === undefined || value === null) continue
    const table = sql.identifier(TABLES[entity] ?? "content_entries")
    const live = ["product", "variant", "collection", "page", "post"].includes(entity)
      ? sql`AND deleted_at IS NULL`
      : sql``
    const ofType = entity.startsWith("cty_")
      ? sql`AND type_id = (SELECT id FROM content_types WHERE public_id = ${entity})`
      : sql``
    // shortcut: reads every record of the kind, an index per field once shops have many thousands
    const rows = await db.all<{ id: string }>(
      sql`SELECT public_id AS id FROM ${table}
        WHERE json_extract(custom_fields, ${`$.${key}`}) = ${value} AND public_id <> ${self}
        ${live} ${ofType} LIMIT 1`,
    )
    if (rows.length > 0) throw new FieldError("FIELD_INVALID", `${name} is already in use`)
  }
}

/** The fields a copy of a record starts with: an `id` stays with the original. */
export async function copiedFields(
  db: Db,
  entity: FieldEntity,
  values: Record<string, unknown> | null,
): Promise<Record<string, unknown> | null> {
  if (!values || Object.keys(values).length === 0) return values
  const own = (await listFieldDefinitions(db, [entity])).filter(({ type }) => type === "id")
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => !own.some((field) => field.key === key)),
  )
}
