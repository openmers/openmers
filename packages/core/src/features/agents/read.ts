import { agents } from "@openmers/db"
import { and, asc, eq, type SQL, sql } from "drizzle-orm"
import { allPermissions } from "../auth"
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

type ReadCtx = Pick<AgentCtx, "platform" | "channel" | "actor">

/**
 * An agent runs with its owner's permissions, so only the owner sees or manages it; a superadmin
 * (who holds every permission) sees all of them. Machine keys own no agent.
 */
function visibleAgents(ctx: ReadCtx): SQL | undefined {
  const inChannel = eq(agents.channelId, ctx.channel.id)
  if ([...allPermissions()].every((p) => ctx.actor.permissions.has(p))) return inChannel
  if (ctx.actor.type !== "admin" || ctx.actor.id === undefined) return sql`0 = 1`
  return and(inChannel, eq(agents.createdBy, ctx.actor.id))
}

/** The caller's agents in the channel, oldest first. */
export async function listAgents(ctx: ReadCtx): Promise<Agent[]> {
  const rows = await ctx.platform.db
    .select()
    .from(agents)
    .where(visibleAgents(ctx))
    .orderBy(asc(agents.createdAt), asc(agents.id))
  return rows.map(toAgent)
}

/** `undefined` for an unknown agent and for one the caller may not see. */
export async function findAgentRow(ctx: ReadCtx, publicId: string): Promise<AgentRow | undefined> {
  const [row] = await ctx.platform.db
    .select()
    .from(agents)
    .where(and(visibleAgents(ctx), eq(agents.publicId, publicId)))
    .limit(1)
  return row
}

export async function getAgent(ctx: ReadCtx, publicId: string): Promise<Agent> {
  const row = await findAgentRow(ctx, publicId)
  if (!row) throw new AgentError("NOT_FOUND", "agent not found")
  return toAgent(row)
}
