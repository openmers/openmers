import { applyDraft, createDraft, editDraft, enqueueStatement, runOutboxOnce } from "@openmers/core"
import { afterAll, afterEach, describe, expect, it } from "vitest"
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

  it("stops when the person who applied it is gone", async () => {
    const { work, jobs, seen, place, sqlite } = await setup(note, { events })
    sqlite.write.prepare("UPDATE admin_users SET status = 'suspended'").run()
    await place()
    await work()
    expect(seen()).toEqual([])
    expect(jobs()[0]?.last_error).toMatch(/apply it again/)
  })
})
