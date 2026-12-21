import { scheduledRuns } from "@openmers/db"
import { describeOnTargets, expectExactlyOneWinner, openTestDb } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { claimRun, STALE_RUN_MS } from "./claimRun"
import { finishRun } from "./finishRun"

const NOW = 1_700_000_000_000
const PERIOD = Math.floor(NOW / 300_000) * 300_000

describeOnTargets("scheduled_runs claiming", (getDb) => {
  const platform = () => sqlitePlatform(getDb())

  it("the same period cannot be claimed twice; a different period can", async () => {
    const p = platform()
    expect(await claimRun(p, { task: "outbox.sweep", period: PERIOD, now: NOW })).toBe(NOW)
    expect(await claimRun(p, { task: "outbox.sweep", period: PERIOD, now: NOW })).toBeNull()
    expect(await claimRun(p, { task: "outbox.sweep", period: PERIOD + 300_000, now: NOW })).toBe(
      NOW,
    )
    expect(await p.db.select().from(scheduledRuns)).toHaveLength(2)
    expect((await p.db.select().from(scheduledRuns))[0]).toMatchObject({
      status: "running",
      startedAt: NOW,
    })
  })

  it("a failed or stale run is claimed again once; a done or fresh one is not", async () => {
    const p = platform()
    const claim = (task: string, now: number) => claimRun(p, { task, period: PERIOD, now })
    const finish = (task: string, status: "done" | "failed") =>
      finishRun(p, { task, period: PERIOD, startedAt: NOW, now: NOW, status })
    await claim("done", NOW)
    await finish("done", "done")
    expect(await claim("done", NOW + 1)).toBeNull()

    await claim("failed", NOW)
    await finish("failed", "failed")
    expect(await claim("failed", NOW + 1)).toBe(NOW + 1)
    expect(await claim("failed", NOW + 2)).toBeNull()

    await claim("stuck", NOW)
    expect(await claim("stuck", NOW + STALE_RUN_MS)).toBeNull()
    expect(await claim("stuck", NOW + STALE_RUN_MS + 1)).toBe(NOW + STALE_RUN_MS + 1)
    expect(await claim("stuck", NOW + STALE_RUN_MS + 2)).toBeNull()
    const rows = await p.db.select().from(scheduledRuns)
    expect(rows.find((row) => row.task === "failed")).toMatchObject({
      status: "running",
      startedAt: NOW + 1,
      error: null,
      finishedAt: null,
    })
  })
})

describe("[sqlite] scheduled_runs two-connection file mode", () => {
  it("exactly one of two processes wins for the same period", async () => {
    const file = openTestDb({ file: true })
    try {
      const conns: Database.Database[] = [file.connect(), file.connect()]
      for (const conn of conns) conn.pragma("busy_timeout = 5000")

      const claim = async (conn: Database.Database) => {
        const won = await claimRun(sqlitePlatform(conn), {
          task: "outbox.sweep",
          period: PERIOD,
          now: NOW + conns.indexOf(conn),
        })
        if (won === null)
          throw Object.assign(new Error("dönem zaten çalışıyor"), { code: "RUN_TAKEN" })
        return NOW
      }
      expectExactlyOneWinner(
        await Promise.allSettled(conns.map((conn) => claim(conn))),
        "RUN_TAKEN",
      )
      expect(conns[0]?.prepare("SELECT count(*) FROM scheduled_runs").pluck().get()).toBe(1)
    } finally {
      file.close()
    }
  })
})
