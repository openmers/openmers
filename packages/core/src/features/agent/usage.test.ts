import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import {
  getAgentDailyTokenLimit,
  getAgentUsage,
  setAgentDailyTokenLimit,
  utcDayStart,
} from "./usage"

const NOW = 1_700_000_000_000
const DAY = 86_400_000

function seedChannel(db: Database.Database, code: string): number {
  db.prepare(
    `INSERT INTO channels
       (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES (?, ?, 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
  ).run(`chn_${code}`, code, NOW, NOW)
  return Number(db.prepare("SELECT id FROM channels WHERE code = ?").pluck().get(code))
}

function seedSession(db: Database.Database, publicId: string, channelId: number): number {
  db.prepare(
    `INSERT INTO agent_sessions
       (public_id, admin_user_id, channel_id, title, status, model, created_at, updated_at)
     VALUES (?, 1, ?, 't', 'idle', NULL, ?, ?)`,
  ).run(publicId, channelId, NOW, NOW)
  return Number(
    db.prepare("SELECT id FROM agent_sessions WHERE public_id = ?").pluck().get(publicId),
  )
}

function addMessage(
  db: Database.Database,
  sessionId: number,
  seq: number,
  role: string,
  usage: unknown,
  createdAt: number,
) {
  db.prepare(
    `INSERT INTO agent_messages (session_id, seq, role, content, usage, created_at)
     VALUES (?, ?, ?, '{}', ?, ?)`,
  ).run(sessionId, seq, role, usage === null ? null : JSON.stringify(usage), createdAt)
}

describeOnTargets("agent usage", (getDb) => {
  it("sums prompt + completion tokens for assistant messages in the channel's UTC day", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    db.prepare(
      `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
       VALUES (1, 'adm_a', 'A', 'a@example.com', 'active', ?, ?)`,
    ).run(NOW, NOW)
    const a = seedChannel(db, "a")
    const b = seedChannel(db, "b")
    const s1 = seedSession(db, "ags_1", a)
    const s2 = seedSession(db, "ags_2", a)
    const sb = seedSession(db, "ags_3", b)
    const day = utcDayStart(NOW)

    addMessage(db, s1, 1, "assistant", { prompt_tokens: 10, completion_tokens: 5 }, day)
    addMessage(db, s1, 2, "user", { prompt_tokens: 999, completion_tokens: 999 }, day)
    addMessage(db, s2, 1, "assistant", { input_tokens: 4, output_tokens: 6 }, day + 1000)
    addMessage(db, s2, 2, "assistant", { total_tokens: 7 }, day + 2000)
    addMessage(db, s2, 3, "assistant", null, day + 3000)
    addMessage(db, s2, 4, "assistant", { prompt_tokens: 100, completion_tokens: 100 }, day - DAY)
    addMessage(db, s2, 5, "assistant", { prompt_tokens: 100, completion_tokens: 100 }, day + DAY)
    addMessage(db, sb, 1, "assistant", { prompt_tokens: 500, completion_tokens: 500 }, day)
    // Malformed usage stored as text counts as 0.
    db.prepare(
      `INSERT INTO agent_messages (session_id, seq, role, content, usage, created_at)
       VALUES (?, 6, 'assistant', '{}', 'not-json', ?)`,
    ).run(s2, day + 4000)

    expect(await getAgentUsage(p, a, day)).toBe(32)
    expect(await getAgentUsage(p, a, day + DAY)).toBe(200)
    expect(await getAgentUsage(p, b, day)).toBe(1000)
  })

  it("resolves the channel limit over global, with 0 as unlimited and a configurable channel value", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    db.prepare(
      `INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
       VALUES (1, 'adm_a', 'A', 'a@example.com', 'active', ?, ?)`,
    ).run(NOW, NOW)
    const a = seedChannel(db, "a")
    const b = seedChannel(db, "b")

    expect(await getAgentDailyTokenLimit(p.db, a)).toBe(0)
    const saved = await setAgentDailyTokenLimit(p, a, 250, NOW, { type: "admin", id: 1 })
    expect(saved).toEqual({ used: 0, limit: 250 })
    expect(await getAgentDailyTokenLimit(p.db, a)).toBe(250)
    expect(await getAgentDailyTokenLimit(p.db, b)).toBe(0)
  })
})
