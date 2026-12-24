import { emailCampaigns } from "@openmers/db"
import { sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../platform"
import { type CampaignAuditInfo, campaignAuditStatement } from "./audit"
import { getCampaign } from "./read"
import {
  type CampaignRef,
  EmailCampaignError,
  type EmailCampaignPlatform,
  type EmailCampaignView,
} from "./types"

/**
 * Ends a running send for good; the waiting jobs find the campaign stopped and mail nobody. One that
 * only waits for its time becomes a draft again.
 */
export async function stopCampaign(
  p: EmailCampaignPlatform,
  ref: CampaignRef,
  now: number,
  audit?: CampaignAuditInfo,
): Promise<EmailCampaignView> {
  const campaign = await getCampaign(p, ref)
  if (campaign.status === "scheduled") return unschedule(p, ref, now, audit)
  if (campaign.status !== "queued")
    throw new EmailCampaignError("INVALID_STATE", "only a campaign on its way can be stopped")
  const running = sql`${emailCampaigns.publicId} = ${ref.publicId}
    AND ${emailCampaigns.status} = 'queued' AND ${emailCampaigns.stoppedAt} IS NULL`
  await p.atomic([
    campaignAuditStatement(
      p.db,
      audit,
      {
        action: "emailCampaigns:stop",
        ...ref,
        before: { status: "queued" },
        after: { status: "stopped", sentCount: campaign.sentCount },
      },
      now,
      sql`EXISTS (SELECT 1 FROM ${emailCampaigns} WHERE ${running})`,
    ),
    sqlStatement(
      sql`UPDATE ${emailCampaigns} SET stopped_at = ${now}, updated_at = ${now} WHERE ${running}`,
    ),
  ])
  return getCampaign(p, ref)
}

async function unschedule(
  p: EmailCampaignPlatform,
  ref: CampaignRef,
  now: number,
  audit?: CampaignAuditInfo,
): Promise<EmailCampaignView> {
  const waiting = sql`${emailCampaigns.publicId} = ${ref.publicId}
    AND ${emailCampaigns.status} = 'queued' AND ${emailCampaigns.scheduledAt} IS NOT NULL
    AND ${emailCampaigns.queuedCount} = 0`
  const result = await p.atomic([
    campaignAuditStatement(
      p.db,
      audit,
      {
        action: "emailCampaigns:unschedule",
        ...ref,
        before: { status: "scheduled" },
        after: { status: "draft" },
      },
      now,
      sql`EXISTS (SELECT 1 FROM ${emailCampaigns} WHERE ${waiting})`,
    ),
    sqlStatement(sql`UPDATE ${emailCampaigns} SET status = 'draft', scheduled_at = NULL,
      recipient_count = 0, updated_at = ${now} WHERE ${waiting}`),
  ])
  if (!affected(result, 1))
    throw new EmailCampaignError("INVALID_STATE", "the campaign has just started")
  return getCampaign(p, ref)
}
