import { collections } from "@openmers/db"
import type { SQL } from "drizzle-orm"
import { sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import { FACET_RULE_CODE } from "../../collections/admin/rules"

/** Rule collections (`filters` facet rule) whose stored value ids intersect `valueIds`. */
function ruleCollectionsFrom(valueIds: SQL): SQL {
  return sql`FROM ${collections} c, json_each(c.filters) op, json_each(json_extract(op.value, '$.args.facetValueIds')) v
    WHERE json_extract(op.value, '$.code') = ${FACET_RULE_CODE} AND v.value IN ${valueIds}`
}

/** Atomic delete guard: true while no collection rule references any of `valueIds` (a subquery). */
export function notInCollectionRule(valueIds: SQL): SQL {
  return sql`NOT EXISTS (SELECT 1 ${ruleCollectionsFrom(valueIds)})`
}

/** Number of distinct rule collections referencing any of `valueIds`; for the refusal message. */
export async function ruleCollectionCount(db: Db, valueIds: SQL): Promise<number> {
  const rows = await db.all<{ n: number }>(
    sql`SELECT count(DISTINCT c.id) AS n ${ruleCollectionsFrom(valueIds)}`,
  )
  return Number(rows[0]?.n ?? 0)
}
