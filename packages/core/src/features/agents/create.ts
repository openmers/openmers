import { agents } from "@openmers/db"
import { count, eq, sql } from "drizzle-orm"
import { guardedInsertStatement } from "../../platform"
import { auditStatement } from "../audit"
import { insertWithPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { agentAuditView } from "./auditView"
import { findAgentTemplate } from "./templates"
import type { Agent, AgentCategory, AgentCtx, AgentTriggerKind } from "./types"
import { AGENTS_MAX_PER_CHANNEL, AgentError } from "./types"
import {
  normalizeAgentCategory,
  normalizeAgentInstructions,
  normalizeAgentName,
  normalizeAllowedTools,
  normalizeEnabled,
  normalizeTriggerFields,
} from "./validation"

export type CreateAgentInput = {
  templateKey?: string | null
  name?: string
  category?: AgentCategory
  triggerKind?: AgentTriggerKind
  cron?: string | null
  event?: string | null
  instructions?: string
  allowedTools?: string[]
  enabled?: boolean
}

export async function createAgent(ctx: AgentCtx, input: CreateAgentInput): Promise<Agent> {
  const adminId = ctx.actor.id
  if (ctx.actor.type !== "admin" || adminId === undefined) {
    throw new AgentError("FORBIDDEN", "only a signed-in admin can manage agents")
  }
  const template = input.templateKey ? findAgentTemplate(input.templateKey) : undefined
  if (input.templateKey && !template) {
    throw new AgentError("INVALID_INPUT", `unknown template: ${input.templateKey}`)
  }
  if (!template && (!input.name || !input.category || !input.triggerKind || !input.instructions)) {
    throw new AgentError(
      "INVALID_INPUT",
      "custom agents require name, category, triggerKind and instructions",
    )
  }
  const name = normalizeAgentName(input.name ?? template?.name ?? "")
  const category = normalizeAgentCategory(input.category ?? template?.category ?? "")
  const trigger = normalizeTriggerFields({
    triggerKind: input.triggerKind ?? template?.triggerKind ?? "",
    cron: input.cron !== undefined ? input.cron : template?.cron,
    event: input.event !== undefined ? input.event : template?.event,
  })
  const instructions = normalizeAgentInstructions(
    input.instructions ?? template?.instructions ?? "",
  )
  const allowedTools = normalizeAllowedTools(input.allowedTools ?? template?.allowedTools ?? [])
  const enabled = input.enabled === undefined ? true : normalizeEnabled(input.enabled)
  const source = template ? "template" : "custom"
  const templateKey = template?.key ?? null

  const [row] = await ctx.platform.db
    .select({ n: count() })
    .from(agents)
    .where(eq(agents.channelId, ctx.channel.id))
  if ((row?.n ?? 0) >= AGENTS_MAX_PER_CHANNEL) {
    throw new AgentError(
      "LIMIT_REACHED",
      `a channel can keep at most ${AGENTS_MAX_PER_CHANNEL} agents`,
    )
  }

  const guard = sql`(SELECT count(*) FROM "agents"
    WHERE "channel_id" = ${ctx.channel.id}) < ${AGENTS_MAX_PER_CHANNEL}`
  const publicId = await insertWithPublicId(
    ctx.platform,
    (id) => [
      auditStatement(
        ctx.platform.db,
        {
          actor: { type: "admin", id: adminId },
          action: "agents:create",
          entityType: "agent",
          entityPublicId: id,
          channelId: ctx.channel.id,
          after: agentAuditView({
            name,
            category,
            ...trigger,
            instructions,
            allowedTools,
            enabled,
          }),
          requestId: ctx.requestId,
        },
        ctx.now,
        guard,
      ),
      guardedInsertStatement(
        agents,
        {
          publicId: id,
          channelId: ctx.channel.id,
          name,
          category,
          source,
          templateKey,
          triggerKind: trigger.triggerKind,
          cron: trigger.cron,
          event: trigger.event,
          instructions,
          allowedTools,
          enabled,
          createdBy: adminId,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        },
        guard,
      ),
    ],
    { prefix: PUBLIC_ID_PREFIXES.agents },
  )
  const [inserted] = await ctx.platform.db
    .select({ id: agents.id })
    .from(agents)
    .where(eq(agents.publicId, publicId))
    .limit(1)
  if (!inserted) {
    throw new AgentError(
      "LIMIT_REACHED",
      `a channel can keep at most ${AGENTS_MAX_PER_CHANNEL} agents`,
    )
  }
  return {
    publicId,
    name,
    category,
    source,
    templateKey,
    ...trigger,
    instructions,
    allowedTools,
    enabled,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  }
}
