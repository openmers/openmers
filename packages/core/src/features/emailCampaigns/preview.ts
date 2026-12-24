import { sanitizeHtml } from "../../lib/sanitize"
import type { Platform } from "../../platform"
import { type DeliveryOptions, previewMarketingMail } from "../notify"
import { groupIdOf } from "./audience"
import { loadCampaign } from "./read"
import {
  campaignRecipientsAfter,
  countCampaignRecipients,
  RECIPIENT_SAMPLE_LIMIT,
} from "./recipients"
import type { CampaignRef, EmailCampaignPlatform } from "./types"

export type CampaignRecipientPreview = { count: number; sample: string[] }
type P = Pick<EmailCampaignPlatform, "db">

/** Who a mail to this group (or to everybody) would reach now, by the same rule as the send. */
export async function previewAudience(
  p: P,
  input: { channelId: number; group: string | null; now: number },
): Promise<CampaignRecipientPreview> {
  return recipientsOf(p, { ...input, groupId: await groupIdOf(p, input.group) })
}

/** Recipients by the same rule as the send: total count and the first few addresses, unmasked. */
export async function previewCampaignRecipients(
  p: P,
  ref: CampaignRef,
  now: number,
): Promise<CampaignRecipientPreview> {
  const { groupId } = await loadCampaign(p, ref)
  return recipientsOf(p, { channelId: ref.channelId, groupId, now })
}

async function recipientsOf(p: P, audience: Parameters<typeof countCampaignRecipients>[1]) {
  const [count, sample] = await Promise.all([
    countCampaignRecipients(p, audience),
    campaignRecipientsAfter(p, audience, 0, RECIPIENT_SAMPLE_LIMIT),
  ])
  return { count, sample: sample.map((row) => row.email) }
}

/** A body as it would arrive, in the shop's e-mail layout. */
export const renderCampaignBody = (
  p: Pick<Platform, "db" | "storage">,
  channelId: number,
  body: string,
  urls: DeliveryOptions["urls"],
) => previewMarketingMail(p, { salesChannelId: channelId, html: sanitizeHtml(body) }, urls)
