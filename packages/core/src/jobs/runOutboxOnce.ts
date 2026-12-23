import { outbox } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import { logError } from "../features/observability/log/logError"
import { claimBatch, isDead, markFailed, markSent } from "../features/outbox"
import { OUTBOX_LIMITS, type OutboxLimits } from "../features/outbox/types"
import { chunked, type Db, inChunks, type Platform } from "../platform"
import { handlerFor, topicOf } from "./registry"
import type { JobHandlers, OutboxJob, OutboxRunCounters } from "./types"

/** Longest text written to the `last_error` column; provider errors may carry bodies. */
const MAX_ERROR_LENGTH = 500

export type RunOutboxOnceInput = {
  now: number
  /** Rows per tick (default 20). */
  limit?: number
  limits?: OutboxLimits
}

function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.length > MAX_ERROR_LENGTH ? message.slice(0, MAX_ERROR_LENGTH) : message
}

/** Fetches the claimed rows in chunks (D1 parameter limit); the order is `claimBatch`'s priority order. */
async function loadClaimed(db: Db, ids: readonly number[]): Promise<OutboxJob[]> {
  const rows = await inChunks(ids, (chunk) =>
    db
      .select({
        id: outbox.id,
        publicId: outbox.publicId,
        kind: outbox.kind,
        event: outbox.event,
        payload: outbox.payload,
        appInstallationId: outbox.appInstallationId,
        webhookUrl: outbox.webhookUrl,
        attempts: outbox.attempts,
      })
      .from(outbox)
      .where(and(inArray(outbox.id, chunk), eq(outbox.status, "sending"))),
  )

  const byId = new Map(rows.map((row) => [Number(row.id), row]))
  return ids.flatMap((id) => {
    const row = byId.get(id)
    if (!row) return []
    return [
      {
        id: Number(row.id),
        publicId: row.publicId,
        kind: row.kind,
        topic: topicOf(row),
        payload: row.payload ?? {},
        appInstallationId: row.appInstallationId === null ? null : Number(row.appInstallationId),
        webhookUrl: row.webhookUrl,
        attempts: row.attempts,
      },
    ]
  })
}

/** Reindex jobs that run side by side; each waits for the database about ten times in a row. */
const PARALLEL_REINDEX = 5

const isReindex = (job: OutboxJob | undefined) =>
  job?.kind === "reindex" && job.topic === "product.changed"

/** Neighbouring reindex jobs together (each writes another product), every other job on its own. */
function parallelGroups(jobs: readonly OutboxJob[]): OutboxJob[][] {
  const groups: OutboxJob[][] = []
  for (const job of jobs) {
    const last = groups.at(-1)
    if (last && isReindex(job) && isReindex(last[0]) && last.length < PARALLEL_REINDEX)
      last.push(job)
    else groups.push([job])
  }
  return groups
}

/**
 * One tick: `claimBatch` → handler for each job → `markSent` / `markFailed`.
 * One job's failure does not stop the others (each row is independent with its own attempts); an unregistered topic
 * becomes `failed` and falls to `dead` at the attempt limit.
 */
export async function runOutboxOnce(
  platform: Platform,
  handlers: JobHandlers,
  input: RunOutboxOnceInput,
): Promise<OutboxRunCounters> {
  const limits = input.limits ?? OUTBOX_LIMITS
  const counters: OutboxRunCounters = { claimed: 0, sent: 0, failed: 0, dead: 0 }

  const ids = await claimBatch(platform, { now: input.now, limit: input.limit ?? 20 })
  counters.claimed = ids.length
  if (ids.length === 0) return counters

  const jobs = await loadClaimed(platform.db, ids)
  const started = Date.now()
  // Every row this tick still owns carries `stamp`; a row requeued (or reclaimed) by another worker no longer matches.
  let stamp = input.now
  async function run(job: OutboxJob): Promise<void> {
    // Webhook rows carry the domain event in `event` (for the signature) but dispatch by kind.
    const handler = handlerFor(handlers, job.kind === "webhook" ? "webhook" : job.topic)
    let error: string | undefined
    if (!handler) {
      error = `UNKNOWN_TOPIC: ${job.topic}`
    } else {
      try {
        await handler(job, { platform, now: input.now })
      } catch (caught) {
        error = describeError(caught)
      }
    }

    // A mark write failing must not abort the tick; the row stays `sending` until `requeueStuck`.
    try {
      if (error === undefined) {
        if (await markSent(platform, job.id, input.now)) counters.sent += 1
        return
      }

      await markFailed(platform, { id: job.id, error, now: input.now, topic: job.topic, limits })
      if (isDead(job.attempts + 1, limits)) counters.dead += 1
      else counters.failed += 1
    } catch (caught) {
      logError("outbox mark failed", caught, { outboxId: job.id, topic: job.topic })
    }
  }

  let done = 0
  for (const group of parallelGroups(jobs)) {
    done += group.length
    // Refresh the claim of these rows and of every row still waiting, so a slow batch is not requeued under us.
    const next = input.now + (Date.now() - started)
    const refresh = (rowIds: number[]) =>
      platform.db
        .update(outbox)
        .set({ claimedAt: next })
        .where(
          and(
            inArray(outbox.id, rowIds),
            eq(outbox.status, "sending"),
            eq(outbox.claimedAt, stamp),
          ),
        )
        .toSQL()
    const waiting = jobs.slice(done).map((rest) => rest.id)
    const owned = await platform.atomic([
      ...group.map((job) => refresh([job.id])),
      ...chunked(waiting).map(refresh),
    ])
    stamp = next
    await Promise.all(group.map((job, index) => (owned[index] ? run(job) : undefined)))
  }

  return counters
}
