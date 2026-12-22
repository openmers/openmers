import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { AGENT_LOCK_STALE_MS } from "../agent/sessions"

/** A run that never got a session waits for its turn behind other runs; past this it is lost. */
const UNSTARTED_MS = 3_600_000

/**
 * Closes what a stopped process left open (a deploy, a crash): the chat would show "Working" and take
 * no message, and the run would stay `running`. The turn is not resumed, because a call that was running
 * may have been carried out. Returns the sessions and runs closed.
 */
export async function releaseStuckAgents(
  p: Pick<Platform, "atomic">,
  now: number,
): Promise<number> {
  const stale = sql`"status" = 'running' AND "updated_at" < ${now - AGENT_LOCK_STALE_MS}`
  const [, sessions = 0, runs = 0] = await p.atomic([
    sqlStatement(sql`UPDATE "agent_tool_calls" SET "status" = 'failed',
        "result_summary" = 'error: INTERRUPTED', "updated_at" = ${now}
      WHERE "status" IN ('running', 'approved')
        AND "session_id" IN (SELECT "id" FROM "agent_sessions" WHERE ${stale})`),
    sqlStatement(sql`UPDATE "agent_sessions"
      SET "status" = 'error', "lock_token" = NULL, "updated_at" = ${now} WHERE ${stale}`),
    sqlStatement(sql`UPDATE "agent_runs" SET "status" = 'failed', "finished_at" = ${now},
        "summary" = 'Interrupted: the server stopped before the run ended.'
      WHERE "status" = 'running' AND (
        ("session_id" IS NULL AND "started_at" < ${now - UNSTARTED_MS})
        OR ("started_at" < ${now - AGENT_LOCK_STALE_MS} AND "session_id" IN
          (SELECT "id" FROM "agent_sessions" WHERE "status" IN ('idle', 'error'))))`),
  ])
  return sessions + runs
}
