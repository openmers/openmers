import { outbox } from "@openmers/db"
import { and, eq, isNull, notInArray, or, type SQL } from "drizzle-orm"
import type { AtomicStatement, Db, Platform } from "../../../platform"
import { SCRUBBED_EVENTS } from "../sensitivePayload"

/**
 * A dead row that can still be delivered. Events in `SCRUBBED_EVENTS` lost their secrets when they
 * died, so a resend would read an empty message.
 */
export function requeueableDeadWhere(publicId: string): SQL {
  return and(
    eq(outbox.publicId, publicId),
    eq(outbox.status, "dead"),
    or(isNull(outbox.event), notInArray(outbox.event, [...SCRUBBED_EVENTS])),
  ) as SQL
}

/**
 * A `dead` row back to `pending`, attempts reset to 0 (`admin.outbox.requeue`). Conditional on `dead`,
 * so a second click does not rewind a row already sent.
 */
export function requeueDeadStatement(db: Db, publicId: string, now: number): AtomicStatement {
  return db
    .update(outbox)
    .set({
      status: "pending",
      attempts: 0,
      lastError: null,
      claimedAt: null,
      nextAttemptAt: now,
      updatedAt: now,
    })
    .where(requeueableDeadWhere(publicId))
    .toSQL()
}

export type RequeueDeadResult = "requeued" | "not_found" | "payload_cleared"

/**
 * `requeued` = the row moved to `pending` in this call; `payload_cleared` = it is dead but its
 * secrets were scrubbed. `before` statements (e.g. a guarded audit row) run first in the same transaction.
 */
export async function requeueDead(
  p: Pick<Platform, "db" | "atomic">,
  publicId: string,
  now: number,
  before: readonly AtomicStatement[] = [],
): Promise<RequeueDeadResult> {
  const result = await p.atomic([...before, requeueDeadStatement(p.db, publicId, now)])
  if ((result[before.length] ?? 0) > 0) return "requeued"
  const [dead] = await p.db
    .select({ id: outbox.id })
    .from(outbox)
    .where(and(eq(outbox.publicId, publicId), eq(outbox.status, "dead")))
    .limit(1)
  return dead ? "payload_cleared" : "not_found"
}
