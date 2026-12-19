import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { loadChannels } from "../channels"
import { createAgentMemory } from "./create"
import { deleteAgentMemory } from "./delete"
import { listAgentMemories } from "./list"
import type { AgentMemoryCtx } from "./types"
import { AGENT_MEMORY_MAX_PER_CHANNEL, AgentMemoryError } from "./types"
import { updateAgentMemory } from "./update"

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
  const ctx: AgentMemoryCtx = { platform, channel: channelA, actor, now: NOW }
  const ctxB: AgentMemoryCtx = { platform, channel: channelB, actor, now: NOW }
  return { platform, db, ctx, ctxB, channelA }
}

describeOnTargets("agent memory", (getDb) => {
  it("creates, updates, deletes and scopes entries to the current channel", async () => {
    const h = await harness(getDb())
    const created = await createAgentMemory(h.ctx, {
      kind: "rule",
      content: "  Refund only within 14 days.  ",
    })
    expect(created.publicId).toMatch(/^agm_/)
    expect(created.content).toBe("Refund only within 14 days.")
    expect(await listAgentMemories(h.ctx)).toEqual([created])
    expect(await listAgentMemories(h.ctxB)).toEqual([])

    await expect(
      updateAgentMemory(h.ctxB, { publicId: created.publicId, content: "x" }),
    ).rejects.toBeInstanceOf(AgentMemoryError)
    await expect(deleteAgentMemory(h.ctxB, created.publicId)).rejects.toBeInstanceOf(
      AgentMemoryError,
    )

    const updated = await updateAgentMemory(h.ctx, {
      publicId: created.publicId,
      kind: "fact",
      content: "Free shipping over 50.",
    })
    expect(updated).toMatchObject({ kind: "fact", content: "Free shipping over 50." })
    await deleteAgentMemory(h.ctx, created.publicId)
    expect(await listAgentMemories(h.ctx)).toEqual([])
  })

  it("keeps the 50-entry cap when a row is added between the count and the insert", async () => {
    const h = await harness(getDb())
    const channelId = Number(
      h.db.prepare("SELECT id FROM channels WHERE public_id = 'chn_main'").pluck().get(),
    )
    const insert = h.db.prepare(
      `INSERT INTO agent_memories (public_id, channel_id, kind, content, created_by, created_at, updated_at)
       VALUES (?, ?, 'fact', 'seeded', 1, ?, ?)`,
    )
    for (let i = 0; i < AGENT_MEMORY_MAX_PER_CHANNEL - 1; i += 1) {
      insert.run(`agm_seed_${String(i).padStart(4, "0")}`, channelId, NOW, NOW)
    }
    let injected = false
    const racing = {
      ...h.ctx,
      platform: {
        ...h.platform,
        atomic: async (statements: Parameters<typeof h.platform.atomic>[0]) => {
          if (!injected) {
            injected = true
            insert.run("agm_racer", channelId, NOW, NOW)
          }
          return h.platform.atomic(statements)
        },
      },
    } as AgentMemoryCtx
    await expect(createAgentMemory(racing, { kind: "note", content: "one more" })).rejects.toThrow(
      /at most 50/,
    )
    expect(
      h.db
        .prepare("SELECT count(*) FROM agent_memories WHERE channel_id = ?")
        .pluck()
        .get(channelId),
    ).toBe(AGENT_MEMORY_MAX_PER_CHANNEL)
  })

  it("rejects invalid input and enforces the 50-entry channel limit", async () => {
    const h = await harness(getDb())
    await expect(
      createAgentMemory(h.ctx, { kind: "rule", content: "x".repeat(501) }),
    ).rejects.toThrow(/content/)
    await expect(
      createAgentMemory(h.ctx, { kind: "other" as never, content: "ok" }),
    ).rejects.toThrow(/kind/)

    const channelId = Number(
      h.db.prepare("SELECT id FROM channels WHERE public_id = 'chn_main'").pluck().get(),
    )
    const insert = h.db.prepare(
      `INSERT INTO agent_memories (public_id, channel_id, kind, content, created_by, created_at, updated_at)
       VALUES (?, ?, 'fact', 'seeded', 1, ?, ?)`,
    )
    for (let i = 0; i < AGENT_MEMORY_MAX_PER_CHANNEL; i += 1) {
      insert.run(`agm_seed_${String(i).padStart(4, "0")}`, channelId, NOW, NOW)
    }
    await expect(createAgentMemory(h.ctx, { kind: "note", content: "one more" })).rejects.toThrow(
      /at most 50/,
    )
    // Another channel still has room.
    await expect(
      createAgentMemory(h.ctxB, { kind: "note", content: "other" }),
    ).resolves.toMatchObject({
      kind: "note",
    })
  })
})
