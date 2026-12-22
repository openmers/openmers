import { agentRuns, agentSessions, agents } from "@openmers/db"
import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm"
import { matchesCron, utcMinuteKey } from "../../lib/cron"
import type { Platform } from "../../platform"
import { sqlStatement } from "../../platform"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"

export type AgentRunTrigger = "manual" | "schedule" | "event"
export type AgentRunStatus = "running" | "done" | "failed" | "awaiting_approval"

export type AgentRun = {
  publicId: string
  agentId: number
  trigger: AgentRunTrigger
  periodKey: string | null
  status: AgentRunStatus
  sessionId: number | null
  sessionPublicId: string | null
  summary: string | null
  startedAt: number
  finishedAt: number | null
}

export type AgentRow = typeof agents.$inferSelect
type P = Pick<Platform, "db" | "atomic">

function toRun(
  row: typeof agentRuns.$inferSelect,
  sessionPublicId: string | null = null,
): AgentRun {
  return {
    publicId: row.publicId,
    agentId: Number(row.agentId),
    trigger: row.trigger as AgentRunTrigger,
    periodKey: row.periodKey,
    status: row.status as AgentRunStatus,
    sessionId: row.sessionId === null ? null : Number(row.sessionId),
    sessionPublicId,
    summary: row.summary,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
  }
}

/**
 * Starts one run when the agent exists and is enabled; returns null for a disabled agent or when the
 * `(agent_id, period_key)` unique guard already claimed this period.
 */
export async function startAgentRun(
  p: P,
  agentId: number,
  trigger: AgentRunTrigger,
  periodKey: string | null = null,
  now = Date.now(),
): Promise<AgentRun | null> {
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.agent_runs)
  const [n = 0] = await p.atomic([
    sqlStatement(sql`INSERT INTO "agent_runs"
      ("public_id", "agent_id", "trigger", "period_key", "status", "started_at")
      SELECT ${publicId}, "id", ${trigger}, ${periodKey}, 'running', ${now}
      FROM "agents" WHERE "id" = ${agentId} AND "enabled" = 1
      ON CONFLICT DO NOTHING`),
  ])
  if (n <= 0) return null
  const [row] = await p.db
    .select({ run: agentRuns, sessionPublicId: agentSessions.publicId })
    .from(agentRuns)
    .leftJoin(agentSessions, eq(agentSessions.id, agentRuns.sessionId))
    .where(eq(agentRuns.publicId, publicId))
    .limit(1)
  return row ? toRun(row.run, row.sessionPublicId) : null
}

export async function findAgentRun(
  p: Pick<Platform, "db">,
  publicId: string,
): Promise<AgentRun | null> {
  const [row] = await p.db
    .select({ run: agentRuns, sessionPublicId: agentSessions.publicId })
    .from(agentRuns)
    .leftJoin(agentSessions, eq(agentSessions.id, agentRuns.sessionId))
    .where(eq(agentRuns.publicId, publicId))
    .limit(1)
  return row ? toRun(row.run, row.sessionPublicId) : null
}

export async function updateAgentRun(
  p: Pick<Platform, "db">,
  publicId: string,
  patch: {
    status?: AgentRunStatus
    sessionId?: number | null
    summary?: string | null
    finishedAt?: number | null
  },
): Promise<AgentRun | null> {
  await p.db.update(agentRuns).set(patch).where(eq(agentRuns.publicId, publicId))
  return findAgentRun(p, publicId)
}

/** Latest runs of one agent, newest first. */
export async function listAgentRuns(
  p: Pick<Platform, "db">,
  agentId: number,
  limit = 20,
): Promise<AgentRun[]> {
  const rows = await p.db
    .select({ run: agentRuns, sessionPublicId: agentSessions.publicId })
    .from(agentRuns)
    .leftJoin(agentSessions, eq(agentSessions.id, agentRuns.sessionId))
    .where(eq(agentRuns.agentId, agentId))
    .orderBy(desc(agentRuns.startedAt), desc(agentRuns.id))
    .limit(limit)
  return rows.map((row) => toRun(row.run, row.sessionPublicId))
}

export async function findAgentRowById(
  p: Pick<Platform, "db">,
  agentId: number,
): Promise<AgentRow | null> {
  const [row] = await p.db.select().from(agents).where(eq(agents.id, agentId)).limit(1)
  return row ?? null
}

/** The agent whose run owns this session, or null for a plain chat session. */
export async function findAgentRowBySessionId(
  p: Pick<Platform, "db">,
  sessionId: number,
): Promise<AgentRow | null> {
  const [row] = await p.db
    .select({ agent: agents })
    .from(agentRuns)
    .innerJoin(agents, eq(agents.id, agentRuns.agentId))
    .where(eq(agentRuns.sessionId, sessionId))
    .limit(1)
  return row?.agent ?? null
}

/** Enabled cron agents whose expression matches the current UTC minute. */
export async function listDueCronAgents(p: Pick<Platform, "db">, now: number): Promise<AgentRow[]> {
  const rows = await p.db
    .select()
    .from(agents)
    .where(
      and(eq(agents.enabled, true), eq(agents.triggerKind, "schedule"), isNotNull(agents.cron)),
    )
  return rows.filter((row) => row.cron !== null && matchesCron(row.cron, now))
}

export const MAX_CRON_STARTS_PER_TICK = 25
const CRON_CATCH_UP_MINUTES = 4

/**
 * Starts at most MAX_CRON_STARTS_PER_TICK cron runs, lowest agent id first. Each agent is keyed on its
 * latest due UTC minute within the catch-up window, so leftovers from a capped tick start on the next
 * one; an agent whose latest due minute is already claimed is up to date and skipped.
 */
export async function startCronAgentRuns(
  p: P,
  now: number,
): Promise<{ agent: AgentRow; run: AgentRun }[]> {
  const rows = await p.db
    .select()
    .from(agents)
    .where(
      and(eq(agents.enabled, true), eq(agents.triggerKind, "schedule"), isNotNull(agents.cron)),
    )
    .orderBy(asc(agents.id))
  const minutes = Array.from({ length: CRON_CATCH_UP_MINUTES + 1 }, (_, k) => now - k * 60_000)
  const keys = minutes.map(utcMinuteKey)
  const claimed = new Set(
    (
      await p.db
        .select({ agentId: agentRuns.agentId, periodKey: agentRuns.periodKey })
        .from(agentRuns)
        .where(inArray(agentRuns.periodKey, keys))
    ).map((r) => `${Number(r.agentId)}:${r.periodKey}`),
  )
  const out: { agent: AgentRow; run: AgentRun }[] = []
  let attempts = 0
  for (const agent of rows) {
    if (attempts >= MAX_CRON_STARTS_PER_TICK) break
    const cron = agent.cron
    // Skip minutes that ended before the agent existed.
    const k = minutes.findIndex(
      (m) => cron !== null && agent.createdAt < m - (m % 60_000) + 60_000 && matchesCron(cron, m),
    )
    const key = keys[k]
    if (key === undefined || claimed.has(`${agent.id}:${key}`)) continue
    attempts += 1
    const run = await startAgentRun(p, agent.id, "schedule", key, now)
    if (run) out.push({ agent, run })
  }
  return out
}

/** Starts one run per enabled event agent subscribed to `event`; the outbox id prevents duplicates. */
export async function startEventAgentRuns(
  p: P,
  input: { event: string; jobPublicId: string; now: number; channelId?: number },
): Promise<{ agent: AgentRow; run: AgentRun }[]> {
  if (input.channelId === undefined) return []
  const rows = await p.db
    .select()
    .from(agents)
    .where(
      and(
        eq(agents.enabled, true),
        eq(agents.triggerKind, "event"),
        eq(agents.event, input.event),
        eq(agents.channelId, input.channelId),
      ),
    )
  const out: { agent: AgentRow; run: AgentRun }[] = []
  for (const agent of rows) {
    const run = await startAgentRun(p, agent.id, "event", `event:${input.jobPublicId}`, input.now)
    if (run) out.push({ agent, run })
  }
  return out
}
