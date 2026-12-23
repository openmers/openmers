import type { SQL } from "drizzle-orm"
import type { Platform } from "../../platform"
import { enqueueStatement } from "./enqueueStatement"

export const FULL_REINDEX_EVENT = "catalog.full_reindex"

/**
 * Outbox job of the next chunk; the cursor is in the payload, the key merges a duplicate start. With
 * `when` the row is written only if the condition holds (see `enqueueStatement`).
 */
export function fullReindexJob(platform: Platform, cursor: number, now: number, when?: SQL) {
  return enqueueStatement(
    platform.db,
    {
      kind: "reindex",
      event: FULL_REINDEX_EVENT,
      payload: { cursor },
      dedupeKey: `catalog:full:${cursor}`,
    },
    now,
    when,
  )
}
