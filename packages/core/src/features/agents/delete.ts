import { agents } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { auditStatement } from "../audit"
import { agentAuditView } from "./auditView"
import { findAgentRow } from "./read"
import type { AgentCtx } from "./types"
import { AgentError } from "./types"

export async function deleteAgent(
  ctx: Pick<AgentCtx, "platform" | "channel" | "actor" | "now" | "requestId">,
  publicId: string,
): Promise<{ publicId: string }> {
  if (ctx.actor.type !== "admin" || ctx.actor.id === undefined) {
    throw new AgentError("FORBIDDEN", "only a signed-in admin can manage agents")
  }
  const existing = await findAgentRow(ctx, publicId)
  if (!existing) throw new AgentError("NOT_FOUND", "agent not found")
  await ctx.platform.atomic([
    auditStatement(
      ctx.platform.db,
      {
        actor: { type: "admin", id: ctx.actor.id },
        action: "agents:delete",
        entityType: "agent",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        before: agentAuditView(existing),
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    ctx.platform.db
      .delete(agents)
      .where(and(eq(agents.channelId, ctx.channel.id), eq(agents.publicId, publicId)))
      .toSQL(),
  ])
  return { publicId }
}
