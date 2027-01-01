import { canCondition, canFilter, fieldRef, isProductField } from "@openmers/contract/fieldUses"
import { sql } from "drizzle-orm"
import type { Db } from "../../platform"
import { type FieldDefinition, FieldError, type FieldRules } from "./types"

/** Where a field is used besides its record's page; what its type or record cannot do is refused. */
export function checkedUses(
  field: Pick<FieldDefinition, "entity" | "type" | "list" | "rules">,
): Pick<FieldRules, "filter" | "condition" | "categories"> {
  const { filter, condition } = field.rules
  const categories = [
    ...new Set((field.rules.categories ?? []).map((name) => name.trim()).filter(Boolean)),
  ]
  if (filter && !canFilter(field)) {
    throw new FieldError("FIELD_INVALID", "the product list cannot be filtered by this field")
  }
  if (condition && !canCondition(field)) {
    throw new FieldError("FIELD_INVALID", "a collection cannot use this field as a condition")
  }
  if (categories.length > 0 && !isProductField(field.entity)) {
    throw new FieldError("FIELD_INVALID", "only a field of products or variants has categories")
  }
  return {
    ...(filter ? { filter } : {}),
    ...(condition ? { condition } : {}),
    ...(categories.length > 0 ? { categories } : {}),
  }
}

/** Refuses to take a field away from the automatic collections that still ask for it. */
export async function assertNoCollectionUses(
  db: Db,
  field: { entity: string; key: string; rules: { condition?: boolean } },
): Promise<void> {
  if (!field.rules.condition) return
  const rows = await db.all<{ name: string | null }>(
    sql`SELECT (SELECT t.name FROM collection_translations t WHERE t.collection_id = c.id LIMIT 1) AS name
      FROM collections c
      WHERE c.deleted_at IS NULL AND EXISTS (SELECT 1 FROM json_each(c.filters) op,
        json_each(op.value, '$.args.conditions') v
        WHERE json_extract(v.value, '$.field') = ${fieldRef(field)})
      LIMIT 3`,
  )
  if (rows.length === 0) return
  const names = rows.map(({ name }) => name ?? "?").join(", ")
  throw new FieldError("FIELD_CONFLICT", `a collection uses this field as a condition: ${names}`)
}
