import {
  type AtomicStatement,
  type Db,
  defineHandlers,
  enqueueStatement,
  logError,
  type Purge,
} from "@openmers/core"
import type { QueueBinding } from "./bindings"
import type { PurgeOutcome } from "./purge"
import { WAKE } from "./queue"

/** Outbox event of a purge that has to wait. */
export const PURGE_EVENT = "cache.purge"

const RETRY_SECONDS = 60
const BUSY_SECONDS = 15

export type PurgeLaterOptions = {
  send: (tags: readonly string[]) => Promise<PurgeOutcome>
  db: Db
  atomic: (statements: AtomicStatement[]) => Promise<unknown>
  queue?: QueueBinding
  now?: () => number
  log?: (message: string, error: unknown) => void
}

export type HeldPurges = {
  /** From here on tags are only collected: a batch of jobs then costs one purge request. */
  holdPurges(): void
  /** Sends the collected tags. `busy`: more jobs follow at once, so they wait and are merged. */
  releasePurges(busy: boolean): Promise<void>
}

/**
 * `Purge` within the provider's limit (Free plan: 5 requests a minute, 25 in a burst). A purge that was
 * refused, or that a long run of jobs would repeat, becomes an outbox job; the due ones are held
 * together by the consumer and go out as one request.
 */
export function createPurgeLater(opts: PurgeLaterOptions): HeldPurges & { purge: Purge } {
  const log = opts.log ?? logError
  let held: Set<string> | undefined

  async function later(tags: readonly string[], seconds: number): Promise<void> {
    const now = opts.now?.() ?? Date.now()
    const availableAt = now + seconds * 1000
    try {
      const job = { kind: "scheduled", event: PURGE_EVENT, payload: { tags }, availableAt } as const
      await opts.atomic([enqueueStatement(opts.db, job, now)])
      await opts.queue?.send(WAKE, { delaySeconds: seconds + 1 })
    } catch (error) {
      // The copies still expire on their own; the write that asked for the purge must not fail.
      log("cache purge could not be postponed", error)
    }
  }

  async function send(tags: readonly string[]): Promise<void> {
    const outcome = await opts.send(tags)
    if (!outcome.ok && outcome.retry) await later(tags, RETRY_SECONDS)
  }

  return {
    async purge(tags) {
      if (held) for (const tag of tags) held.add(tag)
      else await send(tags)
    },
    holdPurges() {
      held ??= new Set()
    },
    async releasePurges(busy) {
      const tags = [...(held ?? [])]
      held = undefined
      if (tags.length === 0) return
      if (busy) await later(tags, BUSY_SECONDS)
      else await send(tags)
    },
  }
}

export const purgeJobHandlers = defineHandlers({
  [PURGE_EVENT]: async (job, { platform }) => {
    const { tags } = job.payload
    if (Array.isArray(tags)) await platform.purge(tags.map(String))
  },
})
