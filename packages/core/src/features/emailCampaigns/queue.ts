import { emailCampaigns } from "@openmers/db"
import { sql } from "drizzle-orm"
import { sqlStatement } from "../../platform"
import { type MessageChannel, smsBlocker, whyNotReady } from "../messages"
import { type DeliveryOptions, marketingMailBlocker } from "../notify"
import { enqueueStatement } from "../outbox"
import { whatsappBlocker } from "../whatsapp"
import { type CampaignAuditInfo, campaignAuditStatement } from "./audit"
import { blocksOf, getCampaign, loadCampaign } from "./read"
import { countCampaignRecipients } from "./recipients"
import { CAMPAIGN_PRIORITY, EMAIL_CAMPAIGN_FANOUT_EVENT } from "./send"
import {
  type CampaignRef,
  type CampaignSendPlatform,
  EmailCampaignError,
  type EmailCampaignView,
} from "./types"

const MAX_AHEAD_MS = 366 * 86_400_000

/** Why nobody would get it: of the whole shop, and of one group. */
const NOBODY: Record<MessageChannel, [string, string]> = {
  email: [
    "no customer of this shop agreed to marketing mail",
    "nobody in this customer group agreed to marketing mail",
  ],
  whatsapp: [
    "no customer of this shop agreed to messages on WhatsApp",
    "nobody in this customer group agreed to messages on WhatsApp",
  ],
  sms: [
    "no customer of this shop agreed to marketing by SMS",
    "nobody in this customer group agreed to marketing by SMS",
  ],
}

export type QueueCampaignResult = { campaign: EmailCampaignView; queued: number }

/** Starts the send: the campaign is locked and a background job hands the recipients out in pages. */
export async function queueCampaign(
  p: CampaignSendPlatform,
  ref: CampaignRef,
  now: number,
  delivery: DeliveryOptions,
  audit?: CampaignAuditInfo,
  /** Later than now: it waits until then. */
  at?: number,
): Promise<QueueCampaignResult> {
  const campaign = await loadCampaign(p, ref)
  if (campaign.status !== "draft")
    throw new EmailCampaignError("INVALID_STATE", "only draft campaigns can be queued")
  const { groupId, channel } = campaign
  const why = whyNotReady({ channel, subject: campaign.subject, blocks: blocksOf(campaign) })
  if (why) throw new EmailCampaignError("INVALID_STATE", why)
  const blocks = [blocksOf(campaign)]
  const blocker =
    channel === "email"
      ? await marketingMailBlocker(p, ref.channelId, delivery)
      : channel === "sms"
        ? await smsBlocker(p, ref.channelId, blocks, delivery, now)
        : await whatsappBlocker(p, ref.channelId, blocks, { urls: delivery.urls, now })
  if (blocker) throw new EmailCampaignError("INVALID_STATE", blocker)
  if (at !== undefined && (at <= now || at > now + MAX_AHEAD_MS))
    throw new EmailCampaignError("INVALID_INPUT", "choose a time within the next year")
  const recipientCount = await countCampaignRecipients(p, {
    channelId: ref.channelId,
    groupId,
    now,
    channel,
  })
  if (recipientCount === 0) {
    const [ofShop, ofGroup] = NOBODY[channel]
    throw new EmailCampaignError("INVALID_STATE", groupId === null ? ofShop : ofGroup)
  }

  const draft = sql`EXISTS (SELECT 1 FROM ${emailCampaigns}
    WHERE ${emailCampaigns.id} = ${campaign.id} AND ${emailCampaigns.status} = 'draft')`
  const changes = await p.atomic([
    enqueueStatement(
      p.db,
      {
        kind: "notify",
        event: EMAIL_CAMPAIGN_FANOUT_EVENT,
        payload: { campaign: campaign.publicId, at },
        priority: CAMPAIGN_PRIORITY,
        availableAt: at ?? now,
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
        after: { status: "queued", recipientCount, at },
      },
      now,
      draft,
    ),
    sqlStatement(
      sql`UPDATE ${emailCampaigns} SET status = 'queued', scheduled_at = ${at ?? null}, recipient_count = ${recipientCount},
          updated_at = ${now}
        WHERE ${emailCampaigns.id} = ${campaign.id} AND ${emailCampaigns.status} = 'draft'`,
    ),
  ])
  if (changes.at(-1) !== 1)
    throw new EmailCampaignError("INVALID_STATE", "campaign was queued concurrently")
  return { campaign: await getCampaign(p, ref), queued: recipientCount }
}
