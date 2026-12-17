import { agents } from "@openmers/db"
import { and, asc, eq } from "drizzle-orm"
import type { Platform } from "../../platform"
import type { Agent, AgentCategory, AgentCtx, AgentSource, AgentTriggerKind } from "./types"
import { AgentError } from "./types"

export type AgentRow = typeof agents.$inferSelect

export function toAgent(row: AgentRow): Agent {
  return {
    publicId: row.publicId,
    name: row.name,
    category: row.category as AgentCategory,
    source: row.source as AgentSource,
    templateKey: row.templateKey,
    triggerKind: row.triggerKind as AgentTriggerKind,
    cron: row.cron,
    event: row.event,
    instructions: row.instructions,
    allowedTools: Array.isArray(row.allowedTools) ? row.allowedTools : [],
    enabled: row.enabled,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

/** Agents of one channel, oldest first. */
export async function listAgentsByChannel(
  platform: Pick<Platform, "db">,
  channelId: number,
): Promise<Agent[]> {
  const rows = await platform.db
    .select()
    .from(agents)
    .where(eq(agents.channelId, channelId))
    .orderBy(asc(agents.createdAt), asc(agents.id))
  return rows.map(toAgent)
}

export async function listAgents(ctx: Pick<AgentCtx, "platform" | "channel">): Promise<Agent[]> {
  return listAgentsByChannel(ctx.platform, ctx.channel.id)
}

export async function findAgentRow(
  ctx: Pick<AgentCtx, "platform" | "channel">,
  publicId: string,
): Promise<AgentRow | undefined> {
  const [row] = await ctx.platform.db
    .select()
    .from(agents)
    .where(and(eq(agents.channelId, ctx.channel.id), eq(agents.publicId, publicId)))
    .limit(1)
  return row
}

export async function getAgent(
  ctx: Pick<AgentCtx, "platform" | "channel">,
  publicId: string,
): Promise<Agent> {
  const row = await findAgentRow(ctx, publicId)
  if (!row) throw new AgentError("NOT_FOUND", "agent not found")
  return toAgent(row)
}
