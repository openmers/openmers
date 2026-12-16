import { agentMemories } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { AgentMemoryCtx } from "./types"
import { AgentMemoryError } from "./types"

export async function deleteAgentMemory(
  ctx: AgentMemoryCtx,
  publicId: string,
): Promise<{ publicId: string }> {
  const [existing] = await ctx.platform.db
    .select({ id: agentMemories.id })
    .from(agentMemories)
    .where(and(eq(agentMemories.channelId, ctx.channel.id), eq(agentMemories.publicId, publicId)))
    .limit(1)
  if (!existing) throw new AgentMemoryError("NOT_FOUND", "memory entry not found")
  await ctx.platform.db
    .delete(agentMemories)
    .where(and(eq(agentMemories.channelId, ctx.channel.id), eq(agentMemories.publicId, publicId)))
  return { publicId }
}
