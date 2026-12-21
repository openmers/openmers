import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Channel-scoped agent configuration: custom agents and agents created from built-in templates.
// Execution/triggers are a later slice; this surface only stores configuration and lists templates.

const id = z.string().min(1).max(64)
const categorySchema = z.enum([
  "Storefront",
  "Content",
  "Email",
  "Growth",
  "Operations",
  "Reports",
  "Research",
  "Support",
])
const sourceSchema = z.enum(["template", "custom"])
const triggerKindSchema = z.enum(["schedule", "event", "manual"])
const allowedToolsSchema = z.array(z.string().min(1).max(100)).max(100)

const agentSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  category: categorySchema,
  source: sourceSchema,
  templateKey: z.string().nullable(),
  triggerKind: triggerKindSchema,
  cron: z.string().nullable(),
  event: z.string().nullable(),
  instructions: z.string(),
  allowedTools: z.array(z.string()),
  enabled: z.boolean(),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

const templateSchema = z.object({
  key: z.string(),
  name: z.string(),
  category: categorySchema,
  description: z.string(),
  triggerKind: triggerKindSchema,
  cron: z.string().nullable(),
  event: z.string().nullable(),
  instructions: z.string(),
  allowedTools: z.array(z.string()),
})

export const adminAgentsTemplates = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agents_templates",
      risk: "read",
      summary:
        "List the built-in agent templates with their categories, triggers and default tools.",
    }),
  )
  .output(z.object({ items: z.array(templateSchema) }))

export const adminAgentsList = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agents_list",
      risk: "read",
      summary: "List your own agents in the current channel (a superadmin gets every agent).",
    }),
  )
  .output(z.object({ items: z.array(agentSchema) }))

export const adminAgentsGet = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agents_get",
      risk: "read",
      summary: "Read one agent's configuration by public id.",
    }),
  )
  .input(z.object({ publicId: id }))
  .output(agentSchema)

export const adminAgentsCreate = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agents_create",
      risk: "destructive",
      summary: "Create a custom agent or an agent from a template key in the current channel.",
    }),
  )
  .input(
    z.object({
      templateKey: z.string().min(1).max(100).nullable().optional(),
      name: z.string().min(1).max(120).optional(),
      category: categorySchema.optional(),
      triggerKind: triggerKindSchema.optional(),
      cron: z.string().max(100).nullable().optional(),
      event: z.string().max(100).nullable().optional(),
      instructions: z.string().min(1).max(4000).optional(),
      allowedTools: allowedToolsSchema.optional(),
      enabled: z.boolean().optional(),
    }),
  )
  .output(agentSchema)

export const adminAgentsUpdate = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agents_update",
      risk: "destructive",
      summary:
        "Change an agent's name, instructions, trigger fields, allowed tools or enabled state.",
    }),
  )
  .input(
    z.object({
      publicId: id,
      name: z.string().min(1).max(120).optional(),
      category: categorySchema.optional(),
      triggerKind: triggerKindSchema.optional(),
      cron: z.string().max(100).nullable().optional(),
      event: z.string().max(100).nullable().optional(),
      instructions: z.string().min(1).max(4000).optional(),
      allowedTools: allowedToolsSchema.optional(),
      enabled: z.boolean().optional(),
    }),
  )
  .output(agentSchema)

const runStatusSchema = z.enum(["running", "done", "failed", "awaiting_approval"])

const runSchema = z.object({
  publicId: z.string(),
  trigger: z.enum(["manual", "schedule", "event"]),
  periodKey: z.string().nullable(),
  status: runStatusSchema,
  sessionId: z.string().nullable(),
  summary: z.string().nullable(),
  startedAt: z.number().int(),
  finishedAt: z.number().int().nullable(),
})

export const adminAgentsRun = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agents_run",
      risk: "write",
      summary: "Start one manual run of an agent in the current channel.",
    }),
  )
  .input(z.object({ publicId: id }))
  .output(runSchema)

export const adminAgentsRunsList = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agents_runs",
      risk: "read",
      summary: "List the latest runs of an agent in the current channel.",
    }),
  )
  .input(z.object({ publicId: id, limit: z.number().int().min(1).max(20).optional() }))
  .output(z.object({ items: z.array(runSchema) }))

export const adminAgentsDelete = adminProcedure("agent:use")
  .meta(
    agentTool({
      name: "agents_delete",
      risk: "destructive",
      summary: "Delete one of your agents from the current channel (a superadmin can delete any).",
    }),
  )
  .input(z.object({ publicId: id }))
  .output(z.object({ ok: z.literal(true) }))

export const adminAgents = {
  templates: adminAgentsTemplates,
  list: adminAgentsList,
  get: adminAgentsGet,
  create: adminAgentsCreate,
  update: adminAgentsUpdate,
  delete: adminAgentsDelete,
  run: adminAgentsRun,
  runs: { list: adminAgentsRunsList },
}
