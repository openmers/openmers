import { getCampaign } from "./read"
import {
  campaignRecipientsAfter,
  countCampaignRecipients,
  RECIPIENT_SAMPLE_LIMIT,
} from "./recipients"
import type { CampaignRef, EmailCampaignPlatform } from "./types"

export type CampaignRecipientPreview = { count: number; sample: string[] }

/** Recipients by the same rule as the send: total count and the first few addresses, unmasked. */
export async function previewCampaignRecipients(
  p: Pick<EmailCampaignPlatform, "db">,
  ref: CampaignRef,
): Promise<CampaignRecipientPreview> {
  await getCampaign(p, ref)
  const [count, sample] = await Promise.all([
    countCampaignRecipients(p, ref.channelId),
    campaignRecipientsAfter(p, ref.channelId, 0, RECIPIENT_SAMPLE_LIMIT),
  ])
  return { count, sample: sample.map((row) => row.email) }
}
