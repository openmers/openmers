import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Channel-level store memory the chat agent always sees in its system prompt: facts, rules and notes
// managed by admins and available to the agent through the same procedures (parity).
// Rules bind the agent, so its own create/update calls wait for a human ("destructive" risk).

const memoryKindSchema = z.enum(["fact", "rule", "note"])
const memoryContentSchema = z.string().trim().min(1).max(500)

const memorySchema = z.object({
  publicId: z.string(),
  kind: memoryKindSchema,
  content: z.string(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

export const adminAgentMemoryList = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agent_memory_list",
      risk: "read",
      summary:
        "List the channel's store memory entries (facts, rules, notes) the agent always sees.",
    }),
  )
  .output(z.object({ items: z.array(memorySchema) }))

export const adminAgentMemoryCreate = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agent_memory_create",
      risk: "destructive",
      summary:
        "Add a store memory entry to the current channel. A rule binds the agent in every chat; facts and notes are background.",
    }),
  )
  .input(z.object({ kind: memoryKindSchema, content: memoryContentSchema }))
  .output(memorySchema)

export const adminAgentMemoryUpdate = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agent_memory_update",
      risk: "destructive",
      summary: "Change the kind or text of one store memory entry.",
    }),
  )
  .input(
    z.object({
      publicId: z.string().min(1).max(64),
      kind: memoryKindSchema.optional(),
      content: memoryContentSchema.optional(),
    }),
  )
  .output(memorySchema)

export const adminAgentMemoryDelete = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agent_memory_delete",
      risk: "destructive",
      summary: "Delete one store memory entry from the current channel.",
    }),
  )
  .input(z.object({ publicId: z.string().min(1).max(64) }))
  .output(z.object({ ok: z.literal(true) }))

export const adminAgentMemory = {
  list: adminAgentMemoryList,
  create: adminAgentMemoryCreate,
  update: adminAgentMemoryUpdate,
  delete: adminAgentMemoryDelete,
}
