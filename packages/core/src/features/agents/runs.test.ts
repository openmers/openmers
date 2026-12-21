import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { loadChannels } from "../channels"
import { createAgent } from "./create"
import {
  listAgentRuns,
  MAX_CRON_STARTS_PER_TICK,
  startAgentRun,
  startCronAgentRuns,
  startEventAgentRuns,
} from "./runs"
import type { AgentCtx } from "./types"

const NOW = Date.parse("2026-01-05T10:30:00Z")

function seed(db: Database.Database) {
  db.prepare(
    `INSERT INTO channels
       (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES ('chn_main', 'main', 1, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
  ).run(NOW, NOW)
  db.prepare(
    `INSERT INTO channels
       (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES ('chn_second', 'second', 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
  ).run(NOW, NOW)
  db.prepare(
    `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
     VALUES (1, 'adm_a', 'A', 'a@example.com', 'active', ?, ?)`,
  ).run(NOW, NOW)
}

async function harness(db: Database.Database) {
  seed(db)
  const platform = sqlitePlatform(db)
  const channels = await loadChannels(platform)
  const channel = channels[0]
  const channelB = channels.find((entry) => entry.publicId === "chn_second")
  if (!channel || !channelB) throw new Error("no channel")
  const actor = { type: "admin" as const, id: 1, permissions: new Set(["agent:use"]) }
  const ctx: AgentCtx = { platform, channel, actor, now: NOW }
  const ctxB: AgentCtx = { platform, channel: channelB, actor, now: NOW }
  return { platform, ctx, ctxB }
}

describeOnTargets("agent runs", (getDb) => {
  it("guards against a double cron run and never runs disabled agents", async () => {
    const h = await harness(getDb())
    const agent = await createAgent(h.ctx, {
      name: "Cron",
      category: "Reports",
      triggerKind: "schedule",
      cron: "30 10 * * *",
      instructions: "Summarize.",
      allowedTools: ["reports_overview"],
    })
    const row = await h.platform.db
      .select()
      .from((await import("@openmers/db")).agents)
      .then((rows) => rows.find((r) => r.publicId === agent.publicId))
    if (!row) throw new Error("agent row missing")
    const first = await startAgentRun(h.platform, row.id, "schedule", "2026-01-05T10:30", NOW)
    expect(first).toMatchObject({
      status: "running",
      trigger: "schedule",
      periodKey: "2026-01-05T10:30",
    })
    expect(await startAgentRun(h.platform, row.id, "schedule", "2026-01-05T10:30", NOW)).toBeNull()
    const next = await startAgentRun(h.platform, row.id, "schedule", "2026-01-05T10:31", NOW)
    expect(next).not.toBeNull()
    expect(await listAgentRuns(h.platform, row.id)).toHaveLength(2)

    const disabled = await createAgent(h.ctx, {
      name: "Off",
      category: "Reports",
      triggerKind: "manual",
      instructions: "Nothing.",
      allowedTools: [],
      enabled: false,
    })
    const offRow = await h.platform.db
      .select()
      .from((await import("@openmers/db")).agents)
      .then((rows) => rows.find((r) => r.publicId === disabled.publicId))
    if (!offRow) throw new Error("disabled row missing")
    expect(await startAgentRun(h.platform, offRow.id, "manual", null, NOW)).toBeNull()
  })

  it("starts cron runs for matching agents and event runs per outbox job", async () => {
    const h = await harness(getDb())
    const cron = await createAgent(h.ctx, {
      name: "Cron",
      category: "Reports",
      triggerKind: "schedule",
      cron: "30 10 * * *",
      instructions: "Summarize.",
      allowedTools: [],
    })
    const event = await createAgent(h.ctx, {
      name: "Orders",
      category: "Support",
      triggerKind: "event",
      event: "order.placed",
      instructions: "Draft a reply.",
      allowedTools: [],
    })
    await createAgent(h.ctx, {
      name: "Other event",
      category: "Support",
      triggerKind: "event",
      event: "stock.low",
      instructions: "Warn.",
      allowedTools: [],
    })
    const cronRuns = await startCronAgentRuns(h.platform, NOW)
    expect(cronRuns.map((r) => r.agent.publicId)).toEqual([cron.publicId])
    expect(await startCronAgentRuns(h.platform, NOW)).toEqual([])

    const eventRuns = await startEventAgentRuns(h.platform, {
      event: "order.placed",
      jobPublicId: "evt_1",
      now: NOW,
      channelId: h.ctx.channel.id,
    })
    expect(eventRuns.map((r) => r.agent.publicId)).toEqual([event.publicId])
    expect(
      await startEventAgentRuns(h.platform, {
        event: "order.placed",
        jobPublicId: "evt_1",
        now: NOW,
        channelId: h.ctx.channel.id,
      }),
    ).toEqual([])
    // Without a channel nothing starts.
    expect(
      await startEventAgentRuns(h.platform, {
        event: "order.placed",
        jobPublicId: "evt_2",
        now: NOW,
      }),
    ).toEqual([])
  })

  it("an order in channel A starts only A's agent", async () => {
    const h = await harness(getDb())
    await createAgent(h.ctx, {
      name: "Orders A",
      category: "Support",
      triggerKind: "event",
      event: "order.placed",
      instructions: "A.",
      allowedTools: [],
    })
    const eventB = await createAgent(h.ctxB, {
      name: "Orders B",
      category: "Support",
      triggerKind: "event",
      event: "order.placed",
      instructions: "B.",
      allowedTools: [],
    })
    const runs = await startEventAgentRuns(h.platform, {
      event: "order.placed",
      jobPublicId: "evt_order_a",
      now: NOW,
      channelId: h.ctx.channel.id,
    })
    expect(runs.map((r) => r.agent.publicId)).not.toContain(eventB.publicId)
    expect(runs.map((r) => r.agent.channelId)).toEqual([h.ctx.channel.id])
    const runsB = await startEventAgentRuns(h.platform, {
      event: "order.placed",
      jobPublicId: "evt_order_b",
      now: NOW,
      channelId: h.ctxB.channel.id,
    })
    expect(runsB.map((r) => r.agent.publicId)).toEqual([eventB.publicId])
  })

  it("caps cron starts per tick and catches up leftovers on the next tick", async () => {
    const h = await harness(getDb())
    const total = MAX_CRON_STARTS_PER_TICK + 2
    const ids: string[] = []
    for (let i = 0; i < total; i += 1) {
      const agent = await createAgent(h.ctx, {
        name: `Cron ${i}`,
        category: "Reports",
        triggerKind: "schedule",
        cron: "30 10 * * *",
        instructions: "Summarize.",
        allowedTools: [],
      })
      ids.push(agent.publicId)
    }
    const first = await startCronAgentRuns(h.platform, NOW)
    expect(first.map((r) => r.agent.publicId)).toEqual(ids.slice(0, MAX_CRON_STARTS_PER_TICK))
    const second = await startCronAgentRuns(h.platform, NOW + 60_000)
    expect(second.map((r) => r.agent.publicId)).toEqual(ids.slice(MAX_CRON_STARTS_PER_TICK))
    expect(second.map((r) => r.run.periodKey)).toEqual(["2026-01-05T10:30", "2026-01-05T10:30"])
    expect(await startCronAgentRuns(h.platform, NOW + 120_000)).toEqual([])
    // Beyond the catch-up window nothing due remains.
    expect(await startCronAgentRuns(h.platform, NOW + 5 * 60_000)).toEqual([])
  })
})
