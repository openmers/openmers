import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const draftKindSchema = z.enum(["product", "promotion", "paymentMethod"])

const agentDraftSchema = z.object({
  kind: draftKindSchema,
  publicId: z.string(),
  name: z.string(),
  sessionId: z.string(),
  createdAt: z.number().int(),
})

export const adminAgentDraftsList = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agent_drafts_list",
      risk: "read",
      summary: "List drafts the agent created that are still draft or disabled in this channel.",
    }),
  )
  .output(z.object({ items: z.array(agentDraftSchema) }))

const publishDraftItemSchema = z.object({
  kind: draftKindSchema,
  publicId: z.string().min(1).max(64),
})

const recoverableDraftKindSchema = z.enum(["product", "page", "post", "collection", "variant"])

const recoverableDraftSchema = z.object({
  kind: recoverableDraftKindSchema,
  publicId: z.string(),
  name: z.string(),
  sessionId: z.string(),
  createdAt: z.number().int(),
  undoneAt: z.number().int(),
  productPublicId: z.string().optional(),
})

export const adminAgentDraftsRecoverable = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agent_drafts_recoverable",
      risk: "read",
      summary:
        "List undone agent-created drafts still soft-deleted within the 7-day recovery window.",
    }),
  )
  .output(
    z.object({
      items: z.array(recoverableDraftSchema),
      skippedKinds: z.array(z.string()),
    }),
  )

export const adminAgentDraftsRecover = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agent_drafts_recover",
      risk: "write",
      summary: "Restore one undone agent-created draft by kind and public id.",
    }),
  )
  .input(
    z.object({
      kind: z.enum([
        "product",
        "page",
        "post",
        "collection",
        "variant",
        "promotion",
        "paymentMethod",
      ]),
      publicId: z.string().min(1).max(64),
    }),
  )
  .output(
    z.object({
      kind: z.string(),
      publicId: z.string(),
      ok: z.boolean(),
      error: z.string().optional(),
    }),
  )

export const adminAgentDraftsPublish = adminProcedure("agent:publish")
  .input(
    z.union([
      z.object({ items: z.array(publishDraftItemSchema).min(1).max(50) }),
      z.array(publishDraftItemSchema).min(1).max(50),
    ]),
  )
  .output(
    z.object({
      items: z.array(
        z.object({
          kind: draftKindSchema,
          publicId: z.string(),
          ok: z.boolean(),
          error: z.string().optional(),
        }),
      ),
    }),
  )
