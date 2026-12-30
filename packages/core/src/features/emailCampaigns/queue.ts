import { emailCampaigns } from "@openmers/db"
import { sql } from "drizzle-orm"
import { sqlStatement } from "../../platform"
import { whyNotReady } from "../messages"
import { type DeliveryOptions, marketingMailBlocker } from "../notify"
import { enqueueStatement } from "../outbox"
import { telegramBlocker } from "../telegram"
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

/** Without a customer group, and with one. */
const NOBODY = {
  email: [
    "no customer of this shop agreed to marketing mail",
    "nobody in this customer group agreed to marketing mail",
  ],
  whatsapp: [
    "no customer of this shop agreed to messages on WhatsApp",
    "nobody in this customer group agreed to messages on WhatsApp",
  ],
  telegram: [
    "no customer of this shop gets messages on Telegram yet",
    "nobody in this customer group gets messages on Telegram yet",
  ],
} as const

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
  const { urls } = delivery
  const blocker = await {
    email: () => marketingMailBlocker(p, ref.channelId, delivery),
    whatsapp: () => whatsappBlocker(p, ref.channelId, [blocksOf(campaign)], { urls, now }),
    telegram: () => telegramBlocker(p, ref.channelId, [blocksOf(campaign)], urls),
  }[channel]()
  if (blocker) throw new EmailCampaignError("INVALID_STATE", blocker)
  if (at !== undefined && (at <= now || at > now + MAX_AHEAD_MS))
    throw new EmailCampaignError("INVALID_INPUT", "choose a time within the next year")
  const recipientCount = await countCampaignRecipients(p, {
    channelId: ref.channelId,
    groupId,
    now,
    channel,
  })
  if (recipientCount === 0)
    throw new EmailCampaignError("INVALID_STATE", NOBODY[channel][groupId === null ? 0 : 1])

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
