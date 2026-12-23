import { type SQL, sql } from "drizzle-orm"
import type { Db } from "../../platform"
import { type FieldDefinition, FieldError } from "./types"

const LIVE = sql`deleted_at IS NULL`
const TARGETS: Record<string, { table: string; where: SQL }> = {
  product: { table: "products", where: LIVE },
  collection: { table: "collections", where: LIVE },
  page: { table: "pages", where: LIVE },
  post: { table: "posts", where: LIVE },
  file: { table: "media", where: sql`status = 'ready' AND bucket = 'public'` },
}

/** The ids a stored reference value holds. */
export const referenceIds = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [value]).filter((id): id is string => typeof id === "string")

/** Refuses a value that points at a record which does not exist. */
export async function assertReferences(
  db: Db,
  definitions: Iterable<FieldDefinition>,
  values: Readonly<Record<string, unknown>>,
): Promise<void> {
  for (const { type, key, name, rules } of definitions) {
    const ids = type === "reference" ? [...new Set(referenceIds(values[key]))] : []
    if (ids.length === 0) continue
    const target = TARGETS[rules.to ?? ""] ?? {
      table: "content_entries",
      where: sql`type_id = (SELECT id FROM content_types WHERE public_id = ${rules.to})`,
    }
    const rows = await db.all<{ found: number }>(
      sql`SELECT count(*) AS found FROM ${sql.identifier(target.table)}
        WHERE ${target.where} AND public_id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
    )
    if (Number(rows[0]?.found) !== ids.length) {
      throw new FieldError("FIELD_INVALID", `${name} points at a record that does not exist`)
    }
  }
}
