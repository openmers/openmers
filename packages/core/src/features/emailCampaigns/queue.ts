import { emailCampaigns } from "@openmers/db"
import { sql } from "drizzle-orm"
import { sqlStatement } from "../../platform"
import { type DeliveryOptions, marketingMailBlocker } from "../notify"
import { enqueueStatement } from "../outbox"
import { type CampaignAuditInfo, campaignAuditStatement } from "./audit"
import { getCampaign, loadCampaign } from "./read"
import { countCampaignRecipients } from "./recipients"
import { CAMPAIGN_PRIORITY, EMAIL_CAMPAIGN_FANOUT_EVENT } from "./send"
import {
  type CampaignRef,
  type CampaignSendPlatform,
  EmailCampaignError,
  type EmailCampaignView,
} from "./types"

export type QueueCampaignResult = { campaign: EmailCampaignView; queued: number }

/** Starts the send: the campaign is locked and a background job hands the recipients out in pages. */
export async function queueCampaign(
  p: CampaignSendPlatform,
  ref: CampaignRef,
  now: number,
  delivery: DeliveryOptions,
  audit?: CampaignAuditInfo,
): Promise<QueueCampaignResult> {
  const campaign = await loadCampaign(p, ref)
  if (campaign.status !== "draft")
    throw new EmailCampaignError("INVALID_STATE", "only draft campaigns can be queued")
  const blocker = await marketingMailBlocker(p, ref.channelId, delivery)
  if (blocker) throw new EmailCampaignError("INVALID_STATE", blocker)
  const recipientCount = await countCampaignRecipients(p, ref.channelId)
  if (recipientCount === 0)
    throw new EmailCampaignError(
      "INVALID_STATE",
      "no customer of this shop agreed to marketing mail",
    )

  const draft = sql`EXISTS (SELECT 1 FROM ${emailCampaigns}
    WHERE ${emailCampaigns.id} = ${campaign.id} AND ${emailCampaigns.status} = 'draft')`
  const changes = await p.atomic([
    enqueueStatement(
      p.db,
      {
        kind: "notify",
        event: EMAIL_CAMPAIGN_FANOUT_EVENT,
        payload: { campaign: campaign.publicId },
        priority: CAMPAIGN_PRIORITY,
      },
      now,
      draft,
    ),
    campaignAuditStatement(
      p.db,
      audit,
      {
        action: "emailCampaigns:queue",
        ...ref,
        before: { status: "draft" },
        after: { status: "queued", recipientCount },
      },
      now,
      draft,
    ),
    sqlStatement(
      sql`UPDATE ${emailCampaigns} SET status = 'queued', recipient_count = ${recipientCount},
          updated_at = ${now}
        WHERE ${emailCampaigns.id} = ${campaign.id} AND ${emailCampaigns.status} = 'draft'`,
    ),
  ])
  if (changes.at(-1) !== 1)
    throw new EmailCampaignError("INVALID_STATE", "campaign was queued concurrently")
  return { campaign: await getCampaign(p, ref), queued: recipientCount }
}
