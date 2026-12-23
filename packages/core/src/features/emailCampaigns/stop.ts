import { emailCampaigns } from "@openmers/db"
import { sql } from "drizzle-orm"
import { sqlStatement } from "../../platform"
import { type CampaignAuditInfo, campaignAuditStatement } from "./audit"
import { getCampaign } from "./read"
import {
  type CampaignRef,
  EmailCampaignError,
  type EmailCampaignPlatform,
  type EmailCampaignView,
} from "./types"

/** Ends a running send for good; the waiting jobs find the campaign stopped and mail nobody. */
export async function stopCampaign(
  p: EmailCampaignPlatform,
  ref: CampaignRef,
  now: number,
  audit?: CampaignAuditInfo,
): Promise<EmailCampaignView> {
  const campaign = await getCampaign(p, ref)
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
