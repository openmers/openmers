import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { allPermissions } from "../auth"
import { loadChannels } from "../channels"
import { createAgent } from "./create"
import { deleteAgent } from "./delete"
import { getAgent, listAgents } from "./read"
import type { AgentCtx } from "./types"
import { AGENTS_MAX_PER_CHANNEL, AgentError } from "./types"
import { updateAgent } from "./update"

const NOW = 1_700_000_000_000

function seedChannel(db: Database.Database, publicId: string, code: string, isDefault: number) {
  db.prepare(
    `INSERT INTO channels
       (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES (?, ?, ?, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
  ).run(publicId, code, isDefault, NOW, NOW)
}

async function harness(db: Database.Database) {
  seedChannel(db, "chn_main", "main", 1)
  seedChannel(db, "chn_second", "second", 0)
  db.prepare(
    `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
     VALUES (1, 'adm_a', 'A', 'a@example.com', 'active', ?, ?)`,
  ).run(NOW, NOW)
  const platform = sqlitePlatform(db)
  const channels = await loadChannels(platform)
  const channelA = channels.find((channel) => channel.publicId === "chn_main")
  const channelB = channels.find((channel) => channel.publicId === "chn_second")
  if (!channelA || !channelB) throw new Error("seed channels failed")
  const actor = { type: "admin" as const, id: 1, permissions: new Set(["agent:use"]) }
  const ctx: AgentCtx = { platform, channel: channelA, actor, now: NOW }
  const ctxB: AgentCtx = { platform, channel: channelB, actor, now: NOW }
  return { platform, db, ctx, ctxB, channelA }
}

const customInput = {
  name: "My agent",
  category: "Content" as const,
  triggerKind: "manual" as const,
  instructions: "Write concise product copy.",
  allowedTools: ["products_list", "products_update"],
}

describeOnTargets("agents", (getDb) => {
  it("creates, reads, updates, deletes and scopes agents to the current channel", async () => {
    const h = await harness(getDb())
    const created = await createAgent(h.ctx, customInput)
    expect(created.publicId).toMatch(/^agt_/)
    expect(created).toMatchObject({
      name: "My agent",
      source: "custom",
      templateKey: null,
      triggerKind: "manual",
      cron: null,
      event: null,
      allowedTools: ["products_list", "products_update"],
      enabled: true,
    })
    expect(await listAgents(h.ctx)).toEqual([created])
    expect(await listAgents(h.ctxB)).toEqual([])
    expect(await getAgent(h.ctx, created.publicId)).toEqual(created)

    await expect(getAgent(h.ctxB, created.publicId)).rejects.toBeInstanceOf(AgentError)
    await expect(
      updateAgent(h.ctxB, { publicId: created.publicId, name: "Other" }),
    ).rejects.toBeInstanceOf(AgentError)
    await expect(deleteAgent(h.ctxB, created.publicId)).rejects.toBeInstanceOf(AgentError)

    const updated = await updateAgent(h.ctx, {
      publicId: created.publicId,
      name: "Renamed",
      triggerKind: "schedule",
      cron: "0 9 * * 1",
      allowedTools: ["products_list"],
      enabled: false,
    })
    expect(updated).toMatchObject({
      name: "Renamed",
      triggerKind: "schedule",
      cron: "0 9 * * 1",
      event: null,
      enabled: false,
    })
    await deleteAgent(h.ctx, created.publicId)
    expect(await listAgents(h.ctx)).toEqual([])
  })

  it("creates an agent from a template key and validates input", async () => {
    const h = await harness(getDb())
    const created = await createAgent(h.ctx, { templateKey: "weekly_sales_summary" })
    expect(created).toMatchObject({
      source: "template",
      templateKey: "weekly_sales_summary",
      category: "Reports",
      triggerKind: "schedule",
      cron: "0 8 * * 1",
    })
    expect(created.allowedTools.length).toBeGreaterThan(0)

    await expect(createAgent(h.ctx, { templateKey: "missing" })).rejects.toThrow(/template/)
    await expect(createAgent(h.ctx, { name: "x" })).rejects.toThrow(/require/)
    await expect(createAgent(h.ctx, { ...customInput, name: "  " })).rejects.toThrow(/name/)
    await expect(
      createAgent(h.ctx, { ...customInput, instructions: "x".repeat(4001) }),
    ).rejects.toThrow(/instructions/)
    await expect(
      createAgent(h.ctx, { ...customInput, triggerKind: "schedule", cron: "1 2 3" }),
    ).rejects.toThrow(/cron/)
    await expect(
      createAgent(h.ctx, { ...customInput, triggerKind: "event", event: "bad event!" }),
    ).rejects.toThrow(/event/)
    await expect(
      createAgent(h.ctx, { ...customInput, allowedTools: ["not_a_tool"] }),
    ).rejects.toThrow(/unknown agent tool/)
  })

  it("keeps the 30-agent cap when a row is added between the count and the insert", async () => {
    const h = await harness(getDb())
    const channelId = Number(
      h.db.prepare("SELECT id FROM channels WHERE public_id = 'chn_main'").pluck().get(),
    )
    const insert = h.db.prepare(
      `INSERT INTO agents (public_id, channel_id, name, category, source, template_key,
         trigger_kind, cron, event, instructions, allowed_tools, enabled, created_by, created_at, updated_at)
       VALUES (?, ?, 'seeded', 'Content', 'custom', NULL, 'manual', NULL, NULL, 'seeded', '[]', 1, 1, ?, ?)`,
    )
    for (let i = 0; i < AGENTS_MAX_PER_CHANNEL - 1; i += 1) {
      insert.run(`agt_seed_${String(i).padStart(4, "0")}`, channelId, NOW, NOW)
    }
    let injected = false
    const racing = {
      ...h.ctx,
      platform: {
        ...h.platform,
        atomic: async (statements: Parameters<typeof h.platform.atomic>[0]) => {
          if (!injected) {
            injected = true
            insert.run("agt_racer", channelId, NOW, NOW)
          }
          return h.platform.atomic(statements)
        },
      },
    } as AgentCtx
    await expect(createAgent(racing, customInput)).rejects.toThrow(/at most 30/)
    expect(
      h.db.prepare("SELECT count(*) FROM agents WHERE channel_id = ?").pluck().get(channelId),
    ).toBe(AGENTS_MAX_PER_CHANNEL)
  })

  it("enforces the 30-agent channel limit", async () => {
    const h = await harness(getDb())
    const channelId = Number(
      h.db.prepare("SELECT id FROM channels WHERE public_id = 'chn_main'").pluck().get(),
    )
    const insert = h.db.prepare(
      `INSERT INTO agents (public_id, channel_id, name, category, source, template_key,
         trigger_kind, cron, event, instructions, allowed_tools, enabled, created_by, created_at, updated_at)
       VALUES (?, ?, 'seeded', 'Content', 'custom', NULL, 'manual', NULL, NULL, 'seeded', '[]', 1, 1, ?, ?)`,
    )
    for (let i = 0; i < AGENTS_MAX_PER_CHANNEL; i += 1) {
      insert.run(`agt_seed_${String(i).padStart(4, "0")}`, channelId, NOW, NOW)
    }
    await expect(createAgent(h.ctx, customInput)).rejects.toThrow(/at most 30/)
    await expect(createAgent(h.ctxB, customInput)).resolves.toMatchObject({ name: "My agent" })
  })

  it("hands ownership to a non-owner who changes what or when the agent runs", async () => {
    const h = await harness(getDb())
    h.db
      .prepare(
        `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
         VALUES (2, 'adm_b', 'B', 'b@example.com', 'active', ?, ?)`,
      )
      .run(NOW, NOW)
    const owner = (publicId: string) =>
      h.db.prepare("SELECT created_by FROM agents WHERE public_id = ?").pluck().get(publicId)
    const audits = () =>
      h.db
        .prepare("SELECT count(*) FROM audit_log WHERE action = 'agents:owner_change'")
        .pluck()
        .get()
    const { publicId } = await createAgent(h.ctx, { ...customInput, enabled: false })
    const editor = {
      ...h.ctx,
      actor: { type: "admin" as const, id: 2, permissions: new Set(["agent:use"]) },
    }

    await updateAgent(editor, { publicId, name: "Renamed", instructions: customInput.instructions })
    expect(owner(publicId)).toBe(1)
    await updateAgent(editor, { publicId, enabled: true })
    expect(owner(publicId)).toBe(2)
    expect(audits()).toBe(1)

    await updateAgent(h.ctx, { publicId, instructions: "Owner one again." })
    expect(owner(publicId)).toBe(1)
    const superadmin = { ...editor, actor: { ...editor.actor, permissions: allPermissions() } }
    await updateAgent(superadmin, { publicId, allowedTools: ["products_list"] })
    expect(owner(publicId)).toBe(1)
    expect(audits()).toBe(2)
  })

  it("writes audit rows for create, update and delete without dumping instructions", async () => {
    const h = await harness(getDb())
    const { publicId } = await createAgent(h.ctx, customInput)
    await updateAgent(h.ctx, { publicId, enabled: false })
    await deleteAgent(h.ctx, publicId)
    const rows = h.db
      .prepare(
        "SELECT action, before, after FROM audit_log WHERE entity_public_id = ? ORDER BY rowid",
      )
      .all(publicId) as { action: string; before: string | null; after: string | null }[]
    expect(rows.map((r) => r.action)).toEqual(["agents:create", "agents:update", "agents:delete"])
    expect(JSON.parse(rows[1]?.before ?? "{}").enabled).toBe(true)
    expect(JSON.parse(rows[1]?.after ?? "{}").enabled).toBe(false)
    expect(rows.some((r) => `${r.before}${r.after}`.includes(customInput.instructions))).toBe(false)
  })
})
