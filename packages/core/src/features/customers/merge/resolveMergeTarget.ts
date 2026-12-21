import { customers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Db } from "../../../platform"

/** Chains come from repeated merges (B into A, later A into C); a deeper chain is treated as broken. */
const MAX_MERGE_DEPTH = 8

export type MergeTarget = {
  id: number
  publicId: string
  userId: number | null
  state: "active" | "disabled" | "anonymized"
}

/**
 * Follows `merged_into` from `customerId` to the row that was never merged away. A merged row keeps its
 * `email_normalized`, so lookups by email land on it; callers use the final row instead. `null` when the
 * row is missing or the chain is longer than the cap (a cycle included).
 */
export async function resolveMergeTarget(db: Db, customerId: number): Promise<MergeTarget | null> {
  let id = customerId
  for (let depth = 0; depth <= MAX_MERGE_DEPTH; depth++) {
    const [row] = await db
      .select({
        id: customers.id,
        publicId: customers.publicId,
        userId: customers.userId,
        state: customers.state,
        mergedInto: customers.mergedInto,
      })
      .from(customers)
      .where(eq(customers.id, id))
      .limit(1)
    if (!row) return null
    if (row.mergedInto === null) {
      const { mergedInto: _, ...target } = row
      return target
    }
    id = row.mergedInto
  }
  return null
}
