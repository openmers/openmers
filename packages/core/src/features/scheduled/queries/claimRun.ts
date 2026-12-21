import { scheduledRuns } from "@openmers/db"
import { and, eq, lt, or } from "drizzle-orm"
import type { AtomicStatement, Db, Platform } from "../../../platform"

export type ClaimRunInput = {
  task: string
  /** Start of the period according to cron, epoch ms. */
  period: number
  now: number
}

/** A `running` row older than this is taken as a crashed worker and may be claimed again. */
export const STALE_RUN_MS = 15 * 60_000

/**
 * Conditionally inserts the run into the unique `(task, period)` row; exactly one of two triggers wins.
 * An existing row is reclaimed only when it `failed` or has been `running` for `STALE_RUN_MS`, so the
 * next tick retries; otherwise 0 rows are returned and the task does not run.
 */
export function claimRunStatement(db: Db, input: ClaimRunInput): AtomicStatement {
  return db
    .insert(scheduledRuns)
    .values({
      task: input.task,
      period: input.period,
      status: "running",
      startedAt: input.now,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .onConflictDoUpdate({
      target: [scheduledRuns.task, scheduledRuns.period],
      set: {
        status: "running",
        startedAt: input.now,
        finishedAt: null,
        error: null,
        updatedAt: input.now,
      },
      setWhere: or(
        eq(scheduledRuns.status, "failed"),
        and(
          eq(scheduledRuns.status, "running"),
          lt(scheduledRuns.startedAt, input.now - STALE_RUN_MS),
        ),
      ),
    })
    .toSQL()
}

/**
 * The claim token (the `started_at` this call wrote) when this call claimed the run, else `null`.
 * Pass it to `finishRun` so a stale worker cannot close a run another worker reclaimed.
 */
export async function claimRun(
  p: Pick<Platform, "db" | "atomic">,
  input: ClaimRunInput,
): Promise<number | null> {
  const [n = 0] = await p.atomic([claimRunStatement(p.db, input)])
  return n > 0 ? input.now : null
}
