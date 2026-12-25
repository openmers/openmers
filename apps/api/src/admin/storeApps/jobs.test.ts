import {
  applyDraft,
  createDraft,
  editDraft,
  enqueueStatement,
  runOutboxOnce,
  setStoreAppEnabled,
} from "@openmers/core"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { closeAll, harness, NOW } from "../agent/__testing__/harness"
import { testCodeRunner } from "./__testing__/codeRunner"
import { storeAppClock, storeAppHandlers } from "./jobs"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
afterEach(closeAll)

describe("runs of small apps from the outbox", () => {
  const setup = async (body: string, more: object) => {
    const { platform: base, sqlite } = await harness()
    const platform = { ...base, codeRunner }
    const ctx = { platform, now: NOW, actor: { type: "admin" as const, id: 1 } }
    const { publicId } = await createDraft(ctx, { key: "log" })
    const manifest = { name: "Log", records: ["seen"], functions: { run: { file: "run.js" } } }
    const files = {
      "app.json": JSON.stringify({ ...manifest, ...more }),
      "run.js": `export default async (input, { store }) => { ${body} }`,
    }
    const { revision } = await editDraft(ctx, { publicId, files })
    await applyDraft(ctx, { publicId, revision })
    const handlers = storeAppHandlers({} as never)
    // first the event, then the runs it queued
    const work = async (now = NOW) => {
      await runOutboxOnce(platform, handlers, { now })
      return runOutboxOnce(platform, handlers, { now })
    }
    const seen = () => sqlite.write.prepare("SELECT key FROM store_app_records").pluck().all()
    const jobs = () =>
      sqlite.write
        .prepare("SELECT status, last_error FROM outbox WHERE event = 'storeApp.run'")
        .all() as { status: string; last_error: string | null }[]
    const place = () => {
      const payload = { order: "ord_0000000001", channel: 1 }
      const job = { kind: "event" as const, event: "order.placed", payload }
      return platform.atomic([enqueueStatement(platform.db, job, NOW)])
    }
    return { platform, sqlite, work, seen, jobs, place }
  }
  const note = `await store("records.claim", { type: "seen", key: input.data.order ?? input.data.planned, data: 1 })`
  const events = [{ on: "order.placed", run: "run" }]

  it("runs a function after an order and on its schedule", async () => {
    const schedules = [{ cron: "* * * * *", run: "run" }]
    const { platform, work, seen, place } = await setup(note, { events, schedules })
    await place()
    await storeAppClock(platform, NOW)
    await work()
    expect(seen()).toEqual(expect.arrayContaining(["ord_0000000001", "2023-11-14T22:13"]))
  })

  it("keeps a failed run for another try, with the reason", async () => {
    const { work, jobs, place, sqlite } = await setup(`throw new Error("no paper")`, { events })
    await place()
    await work()
    expect(jobs()).toEqual([{ status: "failed", last_error: "log/run: no paper" }])
    sqlite.write.prepare("UPDATE store_apps SET enabled = 0").run()
    await work(NOW + 3_600_000)
    expect(jobs()).toMatchObject([{ status: "sent" }])
  })

  const health = (sqlite: Awaited<ReturnType<typeof setup>>["sqlite"]) =>
    sqlite.write.prepare("SELECT failures, last_error, alerted_at FROM store_apps").get()
  const alerts = (sqlite: Awaited<ReturnType<typeof setup>>["sqlite"]) =>
    sqlite.write
      .prepare("SELECT count(*) FROM outbox WHERE event = 'storeApp.failing'")
      .pluck()
      .get()

  it("tells the owners after two failures, stops after ten and starts over when resumed", async () => {
    const { platform, sqlite, work, place, jobs } = await setup(`throw new Error("no paper")`, {
      events,
    })
    await place()
    await work()
    expect(health(sqlite)).toEqual({ failures: 1, last_error: "run: no paper", alerted_at: null })
    await work(NOW + 3_600_000)
    expect(health(sqlite)).toMatchObject({ failures: 2, alerted_at: expect.any(Number) })
    await work(NOW + 2 * 3_600_000)
    expect(alerts(sqlite)).toBe(1)

    sqlite.write.prepare("UPDATE store_apps SET failures = 10").run()
    const before = jobs().length
    await place()
    await work()
    expect(jobs()).toHaveLength(before)
    const ctx = { platform, now: NOW, actor: { type: "system" as const } }
    await setStoreAppEnabled(ctx, { key: "log", enabled: true })
    await place()
    await work()
    expect(jobs()).toHaveLength(before + 1)
  })

  it("checks every live app once a day and forgets a failure that passed", async () => {
    const body = `if (!(await store("records.get", { type: "seen", key: "up" }))) throw new Error("the service changed")`
    const { platform, sqlite, work, jobs } = await setup(body, { health: "run" })
    // 05:17 in the shop's time zone (UTC)
    const early = Date.UTC(2023, 10, 15, 5, 17)
    await storeAppClock(platform, early)
    await storeAppClock(platform, early + 60_000)
    await work(early)
    expect(jobs()).toEqual([{ status: "failed", last_error: "log: run: the service changed" }])
    sqlite.write
      .prepare(
        `INSERT INTO store_app_records (app_id, draft_id, type, key, data, created_at, updated_at)
         VALUES (1, 0, 'seen', 'up', '1', 0, 0)`,
      )
      .run()
    await work(early + 3_600_000)
    expect(health(sqlite)).toEqual({ failures: 0, last_error: null, alerted_at: null })
  })

  it("warns once a day of an app the store has withdrawn", async () => {
    const { platform, sqlite, work } = await setup("return 1", {})
    const source = { app: "log", version: "1.0.0", publisher: "acme", digest: "a".repeat(64) }
    sqlite.write.prepare("UPDATE store_app_drafts SET source = ?").run(JSON.stringify(source))
    const app = {
      ...source,
      key: "log",
      name: "Log",
      icon: { glyph: "clock", color: "gray" },
      source: "https://github.com/acme/log",
      license: "MIT",
      about: { en: "Writes a line for every order." },
      permissions: [],
      services: [],
      withdrawn: "It loses lines.",
    }
    vi.stubGlobal("fetch", async () => Response.json({ apps: [app] }))
    const early = Date.UTC(2023, 10, 15, 5, 17)
    await storeAppClock(platform, early)
    await work(early)
    vi.unstubAllGlobals()
    expect(health(sqlite)).toMatchObject({
      last_error: "Log was taken out of the app store: It loses lines.",
    })
  })

  it("stops when the person who applied it is gone", async () => {
    const { work, jobs, seen, place, sqlite } = await setup(note, { events })
    sqlite.write.prepare("UPDATE admin_users SET status = 'suspended'").run()
    await place()
    await work()
    expect(seen()).toEqual([])
    expect(jobs()[0]?.last_error).toMatch(/apply it again/)
  })
})
