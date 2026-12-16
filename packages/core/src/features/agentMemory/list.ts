import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import type { AgentMemory, AgentMemoryCtx, AgentMemoryKind } from "./types"

type Row = {
  publicId: string
  kind: string
  content: string
  createdAt: number
  updatedAt: number
}

function toMemory(row: Row): AgentMemory {
  return {
    publicId: row.publicId,
    kind: row.kind as AgentMemoryKind,
    content: row.content,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

/** Memory entries of one channel, oldest first (stable prompt order). */
export async function listAgentMemoriesByChannel(
  platform: Pick<Platform, "batch">,
  channelId: number,
): Promise<AgentMemory[]> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT "public_id" AS "publicId", "kind", "content",
      "created_at" AS "createdAt", "updated_at" AS "updatedAt"
      FROM "agent_memories" WHERE "channel_id" = ${channelId}
      ORDER BY "created_at" ASC, "id" ASC`),
  ])
  return rows.map((row) => toMemory(row as Row))
}

export async function listAgentMemories(
  ctx: Pick<AgentMemoryCtx, "platform" | "channel">,
): Promise<AgentMemory[]> {
  return listAgentMemoriesByChannel(ctx.platform, ctx.channel.id)
}
