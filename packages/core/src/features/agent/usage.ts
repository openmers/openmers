import { sql } from "drizzle-orm"
import { z } from "zod"
import type { Db, Platform } from "../../platform"
import { sqlStatement } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings, registerSetting, resolveSetting, setSetting } from "../settings"

/** Daily token budget per channel; 0 or absent means unlimited. */
export const AGENT_DAILY_TOKEN_LIMIT_KEY = "agent.daily_token_limit"
export const AGENT_USAGE_DAY_MS = 86_400_000
export const AGENT_DAILY_TOKEN_LIMIT_MAX = 1_000_000_000_000

const limitSchema = z.number().int().min(0).max(AGENT_DAILY_TOKEN_LIMIT_MAX)
const limitScopes = ["global", "channel"] as const

registerSetting(AGENT_DAILY_TOKEN_LIMIT_KEY, {
  schema: limitSchema,
  default: 0,
  scopes: limitScopes,
})

export type AgentUsage = { used: number; limit: number }

/** Start of the UTC day that contains `now`. */
export function utcDayStart(now: number): number {
  return Math.floor(now / AGENT_USAGE_DAY_MS) * AGENT_USAGE_DAY_MS
}

function tokenCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0
}

/** Prompt + completion tokens of one stored usage value; missing or malformed values count as 0. */
function usageTokens(raw: unknown): number {
  let usage = raw
  if (typeof usage === "string") {
    try {
      usage = JSON.parse(usage) as unknown
    } catch {
      return 0
    }
  }
  if (usage === null || typeof usage !== "object" || Array.isArray(usage)) return 0
  const u = usage as Record<string, unknown>
  const hasParts =
    "prompt_tokens" in u || "completion_tokens" in u || "input_tokens" in u || "output_tokens" in u
  if (hasParts) {
    return (
      tokenCount(u.prompt_tokens ?? u.input_tokens) +
      tokenCount(u.completion_tokens ?? u.output_tokens)
    )
  }
  return tokenCount(u.total_tokens)
}

/** Sum of prompt + completion tokens used by the channel's assistant messages in one UTC day. */
export async function getAgentUsage(
  platform: Pick<Platform, "batch">,
  channelId: number,
  dayStartMs: number,
): Promise<number> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT m."usage" AS "usage"
      FROM "agent_messages" m
      JOIN "agent_sessions" s ON s."id" = m."session_id"
      WHERE s."channel_id" = ${channelId}
        AND m."role" = 'assistant'
        AND m."created_at" >= ${dayStartMs}
        AND m."created_at" < ${dayStartMs + AGENT_USAGE_DAY_MS}
        AND m."usage" IS NOT NULL`),
  ])
  let total = 0
  for (const row of rows) total += usageTokens(row.usage)
  return total
}

/** Channel → global → 0; a stale stored value counts as unlimited. */
export async function getAgentDailyTokenLimit(db: Db, channelId: number): Promise<number> {
  const rows = await getSettings(db, [
    { scope: "global", scopeId: 0 },
    { scope: "channel", scopeId: channelId },
  ])
  const parsed = limitSchema.safeParse(resolveSetting(AGENT_DAILY_TOKEN_LIMIT_KEY, rows, channelId))
  return parsed.success ? parsed.data : 0
}

/** Today's token usage and the active limit for one channel. */
export async function getAgentUsageSummary(
  platform: Pick<Platform, "db" | "batch">,
  channelId: number,
  now: number,
): Promise<AgentUsage> {
  const [used, limit] = await Promise.all([
    getAgentUsage(platform, channelId, utcDayStart(now)),
    getAgentDailyTokenLimit(platform.db, channelId),
  ])
  return { used, limit }
}

/** Writes the channel's daily limit (audited by `setSetting`) and returns the refreshed summary. */
export async function setAgentDailyTokenLimit(
  platform: Pick<Platform, "db" | "atomic" | "batch">,
  channelId: number,
  limit: number,
  now: number,
  actor: AuditActor,
): Promise<AgentUsage> {
  await setSetting(
    platform,
    { scope: "channel", scopeId: channelId, key: AGENT_DAILY_TOKEN_LIMIT_KEY, value: limit },
    now,
    actor,
  )
  return getAgentUsageSummary(platform, channelId, now)
}
