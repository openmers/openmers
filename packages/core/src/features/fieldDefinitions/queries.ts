import { fieldDefinitions } from "@openmers/db"
import { asc, inArray } from "drizzle-orm"
import type { Db } from "../../platform"
import type { FieldDefinition, FieldEntity, FieldType } from "./types"

export const fieldView = (row: typeof fieldDefinitions.$inferSelect): FieldDefinition => ({
  id: row.publicId,
  entity: row.entity as FieldEntity,
  key: row.key,
  name: row.name,
  description: row.description,
  type: row.type as FieldType,
  list: row.list,
  translated: row.translated,
  rules: row.rules,
  public: row.public,
  labels: row.labels,
})

/** Definitions of the given kinds of records, in the order the shop put them. */
export async function listFieldDefinitions(
  db: Db,
  entities: readonly FieldEntity[],
): Promise<FieldDefinition[]> {
  const rows = await db
    .select()
    .from(fieldDefinitions)
    .where(inArray(fieldDefinitions.entity, [...entities]))
    .orderBy(asc(fieldDefinitions.position), asc(fieldDefinitions.id))
  return rows.map(fieldView)
}
