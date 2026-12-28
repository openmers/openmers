import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { applyDraft } from "./applyDraft"
import { createDraft, editDraft } from "./drafts"
import { queueEventRuns, queueScheduledRuns } from "./triggers"

const MINUTE = 60_000
const NINE = Date.parse("2026-12-23T06:00:00Z") // 09:00 in Istanbul

describeOnTargets("store app triggers", (getDb) => {
  const setup = async (triggers: object, key = "notes", now = NINE - 60 * MINUTE) => {
    const platform = sqlitePlatform(getDb())
    const ctx = { platform, now, actor: { type: "system" as const } }
    const { publicId } = await createDraft(ctx, { key })
    const functions = { run: { file: "run.js" } }
    const files = {
      "app.json": JSON.stringify({ name: "Notes", functions, ...triggers }),
      "run.js": "export default () => 1",
    }
    const { revision } = await editDraft(ctx, { publicId, files })
    await applyDraft(ctx, { publicId, revision })
    const jobs = () =>
      getDb()
        .prepare(
          "SELECT public_id, event, payload FROM outbox WHERE event = 'storeApp.run' ORDER BY id",
        )
        .all()
        .map((row) => {
          const { public_id, payload } = row as { public_id: string; payload: string }
          return { id: public_id, ...JSON.parse(payload) }
        })
    const clock = (at: number) =>
      queueScheduledRuns(platform, { channelId: 1, timeZone: "Europe/Istanbul" }, at)
    return { platform, jobs, clock }
  }
  const placed = {
    topic: "order.placed",
    publicId: "evt_0000000001",
    payload: { order: "ord_0000000001", late: false, channel: 3 },
  }

  it("queues one run per event, however often the event is delivered", async () => {
    const { platform, jobs } = await setup({ events: [{ on: "order.placed", run: "run" }] })
    const queue = (event = placed) => queueEventRuns(platform, event, { channelId: 1 }, NINE)
    await Promise.all([queue(), queue()])
    // sent already: the event's own retry still adds nothing
    getDb().prepare("UPDATE outbox SET status = 'sent'").run()
    await queue()
    expect(jobs()).toHaveLength(1)
    const [job] = jobs()
    expect(job).toMatchObject({ app: "notes", run: "run", channelId: 3 })
    expect(job.input).toEqual({
      id: job.id,
      event: "order.placed",
      data: { order: "ord_0000000001" },
    })
    expect(await queue({ ...placed, topic: "stock.low" })).toBe(0)
    await queue({ ...placed, publicId: "evt_0000000002" })
    expect(jobs()).toHaveLength(2)
  })

  it("tells which product runs low by the ids the shop is asked with", async () => {
    const { platform, jobs } = await setup({ events: [{ on: "stock.low", run: "run" }] })
    getDb().exec(`INSERT INTO tax_categories (id, code, name, created_at, updated_at) VALUES (72, 'low', 'Low', 1, 1);
      INSERT INTO products (id, public_id, created_at, updated_at) VALUES (70, 'prd_low', 1, 1);
      INSERT INTO product_variants (id, public_id, product_id, sku, tax_category_id, created_at, updated_at)
      VALUES (71, 'var_low', 70, 'LOW-1', 72, 1, 1)`)
    const low = { topic: "stock.low", publicId: "evt_0000000003" }
    await queueEventRuns(
      platform,
      { ...low, payload: { variant: 71, channel: 1 } },
      { channelId: 1 },
      NINE,
    )
    expect(jobs()[0].input.data).toEqual({ product: "prd_low", variant: "var_low" })
  })

  it("does not run an app that is switched off", async () => {
    const { platform } = await setup({ events: [{ on: "order.placed", run: "run" }] })
    getDb().prepare("UPDATE store_apps SET enabled = 0").run()
    expect(await queueEventRuns(platform, placed, { channelId: 1 }, NINE)).toBe(0)
  })

  it("follows the shop's clock, once per planned minute, also after a late tick", async () => {
    const { jobs, clock } = await setup({ schedules: [{ cron: "0 9 * * *", run: "run" }] })
    await clock(NINE - MINUTE)
    expect(jobs()).toHaveLength(0)
    await clock(NINE + 3 * MINUTE)
    await clock(NINE + 4 * MINUTE)
    await clock(NINE + 5 * MINUTE)
    expect(jobs().map((job) => job.input.data)).toEqual([{ planned: "2026-12-23T09:00" }])
    await clock(NINE + 24 * 60 * MINUTE)
    expect(jobs()).toHaveLength(2)
  })

  it("does not run for a time before the app was live", async () => {
    const schedules = [{ cron: "0 9 * * *", run: "run" }]
    const { jobs, clock } = await setup({ schedules }, "late", NINE + MINUTE)
    await clock(NINE + 2 * MINUTE)
    expect(jobs()).toHaveLength(0)
  })

  it.each([
    [{ events: [{ on: "order.placed", run: "gone" }] }, /no function gone/],
    [{ events: [{ on: "customer.password_reset", run: "run" }] }, /events/],
    [{ schedules: [{ cron: "often", run: "run" }] }, /five-field/],
  ])("refuses %j", async (triggers, message) => {
    await expect(setup(triggers)).rejects.toThrow(message)
  })
})
