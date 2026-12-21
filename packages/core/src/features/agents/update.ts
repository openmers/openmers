import { agents } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { auditStatement } from "../audit"
import { allPermissions } from "../auth"
import { agentAuditView } from "./auditView"
import { findAgentRow, toAgent } from "./read"
import type { Agent, AgentCategory, AgentCtx, AgentTriggerKind } from "./types"
import { AgentError } from "./types"
import {
  normalizeAgentCategory,
  normalizeAgentInstructions,
  normalizeAgentName,
  normalizeAllowedTools,
  normalizeEnabled,
  normalizeTriggerFields,
} from "./validation"

export type UpdateAgentInput = {
  publicId: string
  name?: string
  category?: AgentCategory
  triggerKind?: AgentTriggerKind
  cron?: string | null
  event?: string | null
  instructions?: string
  allowedTools?: string[]
  enabled?: boolean
}

export async function updateAgent(ctx: AgentCtx, input: UpdateAgentInput): Promise<Agent> {
  if (ctx.actor.type !== "admin" || ctx.actor.id === undefined) {
    throw new AgentError("FORBIDDEN", "only a signed-in admin can manage agents")
  }
  const existing = await findAgentRow(ctx, input.publicId)
  if (!existing) throw new AgentError("NOT_FOUND", "agent not found")
  const touch =
    input.name !== undefined ||
    input.category !== undefined ||
    input.triggerKind !== undefined ||
    input.cron !== undefined ||
    input.event !== undefined ||
    input.instructions !== undefined ||
    input.allowedTools !== undefined ||
    input.enabled !== undefined
  if (!touch) throw new AgentError("INVALID_INPUT", "provide at least one field to update")

  const name = input.name === undefined ? existing.name : normalizeAgentName(input.name)
  const category =
    input.category === undefined ? existing.category : normalizeAgentCategory(input.category)
  const trigger = normalizeTriggerFields({
    triggerKind: input.triggerKind ?? existing.triggerKind,
    cron: input.cron !== undefined ? input.cron : existing.cron,
    event: input.event !== undefined ? input.event : existing.event,
  })
  const instructions =
    input.instructions === undefined
      ? existing.instructions
      : normalizeAgentInstructions(input.instructions)
  const allowedTools =
    input.allowedTools === undefined
      ? existing.allowedTools
      : normalizeAllowedTools(input.allowedTools)
  const enabled = input.enabled === undefined ? existing.enabled : normalizeEnabled(input.enabled)

  // Background runs act with the owner's permissions, so whoever changes what runs or when becomes
  // the owner; only the owner or a superadmin (who holds every permission) keeps the owner as is.
  const adminId = ctx.actor.id
  const behaviorChanged =
    instructions !== existing.instructions ||
    JSON.stringify(allowedTools) !== JSON.stringify(existing.allowedTools) ||
    trigger.triggerKind !== existing.triggerKind ||
    trigger.cron !== existing.cron ||
    trigger.event !== existing.event ||
    (enabled && !existing.enabled)
  const superadmin = [...allPermissions()].every((p) => ctx.actor.permissions.has(p))
  const takeOver = behaviorChanged && existing.createdBy !== adminId && !superadmin

  await ctx.platform.atomic([
    ctx.platform.db
      .update(agents)
      .set({
        name,
        category,
        ...trigger,
        instructions,
        allowedTools,
        enabled,
        ...(takeOver ? { createdBy: adminId } : {}),
        updatedAt: ctx.now,
      })
      .where(and(eq(agents.channelId, ctx.channel.id), eq(agents.publicId, input.publicId)))
      .toSQL(),
    auditStatement(
      ctx.platform.db,
      {
        actor: { type: "admin", id: adminId },
        action: "agents:update",
        entityType: "agent",
        entityPublicId: input.publicId,
        channelId: ctx.channel.id,
        before: agentAuditView(existing),
        after: agentAuditView({ name, category, ...trigger, instructions, allowedTools, enabled }),
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    ...(takeOver
      ? [
          auditStatement(
            ctx.platform.db,
            {
              actor: { type: "admin", id: adminId },
              action: "agents:owner_change",
              entityType: "agent",
              entityPublicId: input.publicId,
              channelId: ctx.channel.id,
              before: { createdBy: existing.createdBy },
              after: { createdBy: adminId },
              requestId: ctx.requestId,
            },
            ctx.now,
          ),
        ]
      : []),
  ])
  const updated = await findAgentRow(ctx, input.publicId)
  if (!updated) throw new AgentError("NOT_FOUND", "agent not found")
  return toAgent(updated)
}
