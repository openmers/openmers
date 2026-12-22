import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { releaseStuckAgents } from "./releaseStuck"

const NOW = 1_800_000_000_000
const MIN = 60_000

describeOnTargets("releaseStuckAgents", (getDb) => {
  it("closes what a stopped process left open and leaves live work alone", async () => {
    const db = getDb()
    db.exec(`
      INSERT INTO channels (public_id, code, is_default, default_currency, currencies, default_lang,
        langs, created_at, updated_at) VALUES ('chn_1', 'main', 1, 'USD', '["USD"]', 'en', '["en"]', 1, 1);
      INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
        VALUES (1, 'adm_a', 'A', 'a@example.com', 'active', 1, 1);
      INSERT INTO agents (id, public_id, channel_id, name, category, trigger_kind, source, instructions,
        allowed_tools, created_by, created_at, updated_at)
        VALUES (1, 'agt_1', 1, 'A', 'Reports', 'manual', 'custom', 'x', '[]', 1, 1, 1);`)
    const session =
      db.prepare(`INSERT INTO agent_sessions (id, public_id, admin_user_id, channel_id,
      title, status, lock_token, created_at, updated_at) VALUES (?, ?, 1, 1, 't', ?, 'tok', 1, ?)`)
    session.run(1, "ags_dead", "running", NOW - 11 * MIN)
    session.run(2, "ags_live", "running", NOW - MIN)
    session.run(3, "ags_wait", "awaiting_approval", NOW - 500 * MIN)
    const call = db.prepare(`INSERT INTO agent_tool_calls (session_id, message_seq, call_id, name,
      input, risk, status, created_at, updated_at) VALUES (?, 1, ?, 'x', '{}', 'write', ?, 1, 1)`)
    call.run(1, "c1", "running")
    call.run(1, "c2", "done")
    call.run(2, "c3", "running")
    const run = db.prepare(`INSERT INTO agent_runs (public_id, agent_id, session_id, "trigger",
      status, started_at) VALUES (?, 1, ?, 'manual', 'running', ?)`)
    run.run("agr_dead", 1, NOW - 12 * MIN)
    run.run("agr_live", 2, NOW - 30 * MIN)
    run.run("agr_queued", null, NOW - 30 * MIN)
    run.run("agr_lost", null, NOW - 61 * MIN)

    const p = sqlitePlatform(db)
    expect(await releaseStuckAgents(p, NOW)).toBe(3)
    expect(await releaseStuckAgents(p, NOW)).toBe(0)
    const all = (query: string) => db.prepare(query).pluck().all()
    expect(all("SELECT status FROM agent_sessions ORDER BY id")).toEqual([
      "error",
      "running",
      "awaiting_approval",
    ])
    expect(all("SELECT status FROM agent_tool_calls ORDER BY id")).toEqual([
      "failed",
      "done",
      "running",
    ])
    expect(all("SELECT public_id FROM agent_runs WHERE status = 'failed' ORDER BY id")).toEqual([
      "agr_dead",
      "agr_lost",
    ])
  })
})
