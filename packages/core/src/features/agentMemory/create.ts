import { agentMemories } from "@openmers/db"
import { count, eq, sql } from "drizzle-orm"
import { guardedInsertStatement } from "../../platform"
import { insertWithPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import type { AgentMemory, AgentMemoryCtx, AgentMemoryKind } from "./types"
import {
  AGENT_MEMORY_MAX_PER_CHANNEL,
  AgentMemoryError,
  normalizeMemoryContent,
  normalizeMemoryKind,
} from "./types"

export type CreateAgentMemoryInput = { kind: AgentMemoryKind; content: string }

export async function createAgentMemory(
  ctx: AgentMemoryCtx,
  input: CreateAgentMemoryInput,
): Promise<AgentMemory> {
  const adminId = ctx.actor.id
  if (ctx.actor.type !== "admin" || adminId === undefined) {
    throw new AgentMemoryError("FORBIDDEN", "only a signed-in admin can manage store memory")
  }
  const kind = normalizeMemoryKind(input.kind)
  const content = normalizeMemoryContent(input.content)
  const [row] = await ctx.platform.db
    .select({ n: count() })
    .from(agentMemories)
    .where(eq(agentMemories.channelId, ctx.channel.id))
  if ((row?.n ?? 0) >= AGENT_MEMORY_MAX_PER_CHANNEL) {
    throw new AgentMemoryError(
      "LIMIT_REACHED",
      `a channel can keep at most ${AGENT_MEMORY_MAX_PER_CHANNEL} memory entries`,
    )
  }
  const guard = sql`(SELECT count(*) FROM "agent_memories"
    WHERE "channel_id" = ${ctx.channel.id}) < ${AGENT_MEMORY_MAX_PER_CHANNEL}`
  const publicId = await insertWithPublicId(
    ctx.platform,
    (id) => [
      guardedInsertStatement(
        agentMemories,
        {
          publicId: id,
          channelId: ctx.channel.id,
          kind,
          content,
          createdBy: adminId,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        },
        guard,
      ),
    ],
    { prefix: PUBLIC_ID_PREFIXES.agent_memories },
  )
  const [inserted] = await ctx.platform.db
    .select({ id: agentMemories.id })
    .from(agentMemories)
    .where(eq(agentMemories.publicId, publicId))
    .limit(1)
  if (!inserted) {
    throw new AgentMemoryError(
      "LIMIT_REACHED",
      `a channel can keep at most ${AGENT_MEMORY_MAX_PER_CHANNEL} memory entries`,
    )
  }
  return { publicId, kind, content, createdAt: ctx.now, updatedAt: ctx.now }
}
