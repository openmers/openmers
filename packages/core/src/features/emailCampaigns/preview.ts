import { getCampaign } from "./read"
import { listCampaignRecipientEmails, RECIPIENT_SAMPLE_LIMIT } from "./recipients"
import type { EmailCampaignPlatform } from "./types"

export type CampaignRecipientPreview = { count: number; sample: string[] }

/**
 * Preview recipients for a campaign using the exact same rule as `queueCampaign`: total count and
 * up to `RECIPIENT_SAMPLE_LIMIT` raw email addresses (admin-only, unmasked).
 */
export async function previewCampaignRecipients(
  p: Pick<EmailCampaignPlatform, "db">,
  publicId: string,
): Promise<CampaignRecipientPreview> {
  await getCampaign(p, publicId)
  const emails = await listCampaignRecipientEmails(p)
  return { count: emails.length, sample: emails.slice(0, RECIPIENT_SAMPLE_LIMIT) }
}
