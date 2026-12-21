import { scheduledRuns } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { claimRun, STALE_RUN_MS } from "./claimRun"
import { finishRun } from "./finishRun"

const NOW = 1_700_000_000_000
const PERIOD = Math.floor(NOW / 300_000) * 300_000
const FINISHED_AT = NOW + 5_000

describeOnTargets("scheduled_runs finishing", (getDb) => {
  const platform = () => sqlitePlatform(getDb())

  it("closes a claimed run as done", async () => {
    const p = platform()
    await claimRun(p, { task: "outbox.sweep", period: PERIOD, now: NOW })

    expect(
      await finishRun(p, {
        task: "outbox.sweep",
        period: PERIOD,
        startedAt: NOW,
        now: FINISHED_AT,
        status: "done",
      }),
    ).toBe(true)
    const row = (await p.db.select().from(scheduledRuns))[0]
    expect(row).toMatchObject({
      status: "done",
      startedAt: NOW,
      finishedAt: FINISHED_AT,
      updatedAt: FINISHED_AT,
      error: null,
    })
  })

  it("closes a claimed run as failed and stores the error", async () => {
    const p = platform()
    await claimRun(p, { task: "outbox.sweep", period: PERIOD, now: NOW })

    expect(
      await finishRun(p, {
        task: "outbox.sweep",
        period: PERIOD,
        startedAt: NOW,
        now: FINISHED_AT,
        status: "failed",
        error: "provider timeout",
      }),
    ).toBe(true)
    const row = (await p.db.select().from(scheduledRuns))[0]
    expect(row).toMatchObject({
      status: "failed",
      finishedAt: FINISHED_AT,
      updatedAt: FINISHED_AT,
      error: "provider timeout",
    })
  })

  it("returns false when no matching run row exists", async () => {
    const p = platform()
    await claimRun(p, { task: "outbox.sweep", period: PERIOD, now: NOW })

    expect(
      await finishRun(p, {
        task: "outbox.sweep",
        period: PERIOD + 300_000,
        startedAt: NOW,
        now: FINISHED_AT,
        status: "done",
      }),
    ).toBe(false)
    const row = (await p.db.select().from(scheduledRuns))[0]
    expect(row).toMatchObject({ status: "running", finishedAt: null })
  })

  it("a stale worker cannot close a run another worker reclaimed", async () => {
    const p = platform()
    const stale = await claimRun(p, { task: "outbox.sweep", period: PERIOD, now: NOW })
    const reclaimedAt = NOW + STALE_RUN_MS + 1
    const fresh = await claimRun(p, { task: "outbox.sweep", period: PERIOD, now: reclaimedAt })
    expect([stale, fresh]).toEqual([NOW, reclaimedAt])

    const finish = (startedAt: number) =>
      finishRun(p, {
        task: "outbox.sweep",
        period: PERIOD,
        startedAt,
        now: FINISHED_AT,
        status: "done",
      })
    expect(await finish(NOW)).toBe(false)
    expect((await p.db.select().from(scheduledRuns))[0]).toMatchObject({
      status: "running",
      startedAt: reclaimedAt,
      finishedAt: null,
    })
    expect(await finish(reclaimedAt)).toBe(true)
  })
})
