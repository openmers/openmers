import { emailAutomations } from "@openmers/db"
import { sql } from "drizzle-orm"
import type { CtxActor } from "../../ctx"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import {
  type CampaignSendPlatform,
  EmailCampaignError,
  validateCampaignFields,
} from "../emailCampaigns"
import { type DeliveryOptions, marketingMailBlocker } from "../notify"
import { getAutomation } from "./read"
import { AUTOMATION_DELAY_MAX_HOURS, type AutomationKind, type AutomationView } from "./types"

export type UpdateAutomationInput = {
  kind: AutomationKind
  enabled?: boolean
  delayHours?: number
  subject?: string
  body?: string
}

/** Changes an automation. Turning it on starts from now: whoever's turn already passed is left alone. */
export async function updateAutomation(
  ctx: {
    platform: CampaignSendPlatform
    channelId: number
    now: number
    delivery: DeliveryOptions
    actor: CtxActor
    requestId?: string
  },
  input: UpdateAutomationInput,
): Promise<AutomationView> {
  const { platform: p, channelId, now } = ctx
  const before = await getAutomation(p, channelId, input.kind)
  const { subject = before.subject, body = before.body } = validateCampaignFields({
    subject: input.subject,
    body: input.body,
  })
  const { enabled = before.enabled, delayHours = before.delayHours } = input
  if (!Number.isInteger(delayHours) || delayHours < 0 || delayHours > AUTOMATION_DELAY_MAX_HOURS)
    throw new EmailCampaignError("INVALID_INPUT", "the wait must be between 0 hours and a year")
  if (enabled && !before.enabled) {
    const blocker = await marketingMailBlocker(p, channelId, ctx.delivery)
    if (blocker) throw new EmailCampaignError("INVALID_STATE", blocker)
  }
  const t = emailAutomations
  await p.atomic([
    p.db
      .insert(t)
      .values({
        channelId,
        kind: input.kind,
        enabledAt: enabled ? now : null,
        delayHours,
        subject,
        body,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [t.channelId, t.kind],
        set: {
          enabledAt: enabled ? sql`coalesce(${t.enabledAt}, ${now})` : null,
          delayHours,
          subject,
          body,
          updatedAt: now,
        },
      })
      .toSQL(),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "emailAutomations:update",
        entityType: "email_automation",
        entityPublicId: input.kind,
        channelId,
        before: { enabled: before.enabled, delayHours: before.delayHours, subject: before.subject },
        after: { enabled, delayHours, subject },
        requestId: ctx.requestId,
      },
      now,
    ),
  ])
  return getAutomation(p, channelId, input.kind)
}
