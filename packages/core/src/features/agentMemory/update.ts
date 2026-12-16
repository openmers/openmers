import { agentMemories } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { AgentMemory, AgentMemoryCtx, AgentMemoryKind } from "./types"
import { AgentMemoryError, normalizeMemoryContent, normalizeMemoryKind } from "./types"

export type UpdateAgentMemoryInput = {
  publicId: string
  kind?: AgentMemoryKind
  content?: string
}

export async function updateAgentMemory(
  ctx: AgentMemoryCtx,
  input: UpdateAgentMemoryInput,
): Promise<AgentMemory> {
  const kind = input.kind === undefined ? undefined : normalizeMemoryKind(input.kind)
  const content = input.content === undefined ? undefined : normalizeMemoryContent(input.content)
  if (kind === undefined && content === undefined) {
    throw new AgentMemoryError("INVALID_INPUT", "provide kind or content to update")
  }
  const [existing] = await ctx.platform.db
    .select({
      id: agentMemories.id,
      publicId: agentMemories.publicId,
      kind: agentMemories.kind,
      content: agentMemories.content,
      createdAt: agentMemories.createdAt,
      updatedAt: agentMemories.updatedAt,
    })
    .from(agentMemories)
    .where(
      and(eq(agentMemories.channelId, ctx.channel.id), eq(agentMemories.publicId, input.publicId)),
    )
    .limit(1)
  if (!existing) throw new AgentMemoryError("NOT_FOUND", "memory entry not found")
  const nextKind = kind ?? (existing.kind as AgentMemoryKind)
  const nextContent = content ?? existing.content
  await ctx.platform.db
    .update(agentMemories)
    .set({ kind: nextKind, content: nextContent, updatedAt: ctx.now })
    .where(
      and(eq(agentMemories.channelId, ctx.channel.id), eq(agentMemories.publicId, input.publicId)),
    )
  return {
    publicId: existing.publicId,
    kind: nextKind,
    content: nextContent,
    createdAt: existing.createdAt,
    updatedAt: ctx.now,
  }
}
