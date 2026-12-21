import { outbox } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import { eq } from "drizzle-orm"
import { afterEach, expect, it, vi } from "vitest"
import { sqlitePlatform } from "../features/__testing__/sqlitePlatform"
import { enqueueStatement, requeueStuck } from "../features/outbox"
import { OUTBOX_LIMITS } from "../features/outbox/types"
import { defineHandlers } from "./registry"
import { runOutboxOnce } from "./runOutboxOnce"

const NOW = 1_700_000_000_000

describeOnTargets("runOutboxOnce claim refresh", (getDb) => {
  afterEach(() => {
    vi.useRealTimers()
  })

  const enqueue = (p: ReturnType<typeof sqlitePlatform>, publicIds: string[]) =>
    p.atomic(
      publicIds.map((publicId) =>
        enqueueStatement(p.db, { publicId, kind: "notify", payload: {} }, NOW),
      ),
    )

  it("skips a waiting row that was requeued while an earlier row ran", async () => {
    const p = sqlitePlatform(getDb())
    await enqueue(p, ["evt_a", "evt_b"])
    const seen: string[] = []
    const handlers = defineHandlers({
      notify: async (job) => {
        seen.push(job.publicId)
        // Simulates another tick's sweep running long after the claim timeout.
        await requeueStuck(p, { now: NOW + OUTBOX_LIMITS.claimTimeoutMs + 60_000 })
      },
    })

    await runOutboxOnce(p, handlers, { now: NOW })

    expect(seen).toEqual(["evt_a"])
    const [b] = await p.db.select().from(outbox).where(eq(outbox.publicId, "evt_b"))
    expect(b).toMatchObject({ status: "failed", claimedAt: null })
  })

  it("keeps waiting rows claimed across a tick longer than the claim timeout", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(NOW)
    const p = sqlitePlatform(getDb())
    await enqueue(p, ["evt_a", "evt_b", "evt_c"])
    const step = (OUTBOX_LIMITS.claimTimeoutMs * 2) / 3
    const seen: string[] = []
    let requeued = -1
    const handlers = defineHandlers({
      notify: async (job) => {
        seen.push(job.publicId)
        vi.setSystemTime(Date.now() + step)
        // Another worker sweeps while evt_b runs, past the timeout measured from the tick start.
        if (job.publicId === "evt_b") requeued = await requeueStuck(p, { now: Date.now() })
      },
    })

    const counters = await runOutboxOnce(p, handlers, { now: NOW })

    expect(requeued).toBe(0)
    expect(seen).toEqual(["evt_a", "evt_b", "evt_c"])
    expect(counters).toMatchObject({ claimed: 3, sent: 3, failed: 0 })
    const rows = await p.db.select().from(outbox)
    expect(rows.map((row) => [row.status, row.attempts])).toEqual([
      ["sent", 0],
      ["sent", 0],
      ["sent", 0],
    ])
  })
})
