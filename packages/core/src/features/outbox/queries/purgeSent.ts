import { outbox } from "@openmers/db"
import { and, eq, inArray, lte } from "drizzle-orm"
import type { AtomicStatement, Db, Platform } from "../../../platform"
import { OUTBOX_LIMITS, type OutboxLimits } from "../types"

export type PurgeSentInput = {
  now: number
  limits?: Pick<OutboxLimits, "sentRetentionMs">
  /** Rows per statement; after a long outage one unbounded delete would hold the database too long. */
  batch?: number
}

const BATCH = 1_000
/** The rest waits for the next sweep, five minutes later. */
const MAX_BATCHES = 20

// Retention age is measured on `created_at`: the `(status, created_at)` index allows a sweep without a full
// scan (catalog 01 index decision).
export function purgeSentStatement(db: Db, input: PurgeSentInput): AtomicStatement {
  const retention = (input.limits ?? OUTBOX_LIMITS).sentRetentionMs
  const old = db
    .select({ id: outbox.id })
    .from(outbox)
    .where(and(eq(outbox.status, "sent"), lte(outbox.createdAt, input.now - retention)))
    .limit(input.batch ?? BATCH)
  return db.delete(outbox).where(inArray(outbox.id, old)).toSQL()
}

/** Number of deleted rows. */
export async function purgeSent(
  p: Pick<Platform, "db" | "atomic">,
  input: PurgeSentInput,
): Promise<number> {
  let deleted = 0
  for (let i = 0; i < MAX_BATCHES; i += 1) {
    const [n = 0] = await p.atomic([purgeSentStatement(p.db, input)])
    deleted += n
    if (n < (input.batch ?? BATCH)) break
  }
  return deleted
}
