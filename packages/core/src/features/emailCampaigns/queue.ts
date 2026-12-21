import { emailCampaigns } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { enqueueStatement } from "../outbox"
import { type CampaignAuditInfo, campaignAuditStatement } from "./audit"
import { deliveryCountsByCampaign, toCampaignView } from "./read"
import { listCampaignRecipientEmails } from "./recipients"
import { EmailCampaignError, type EmailCampaignView } from "./types"

export const EMAIL_CAMPAIGN_SEND_EVENT = "email_campaign.send"

export type QueueCampaignResult = { campaign: EmailCampaignView; queued: number }

/**
 * Enqueues one outbox message per customer with granted marketing email consent, then marks the
 * campaign `queued`. Sending itself is not implemented in this slice.
 */
export async function queueCampaign(
  p: Pick<Platform, "atomic" | "db">,
  publicId: string,
  now: number,
  audit?: CampaignAuditInfo,
): Promise<QueueCampaignResult> {
  const [campaign] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.publicId, publicId))
    .limit(1)
  if (!campaign) throw new EmailCampaignError("NOT_FOUND", "campaign not found")
  if (campaign.status !== "draft")
    throw new EmailCampaignError("INVALID_STATE", "only draft campaigns can be queued")

  const emails = await listCampaignRecipientEmails(p)
  const recipients = emails.map((email) => ({ email }))

  const statements = recipients.map((r) =>
    enqueueStatement(
      p.db,
      {
        kind: "notify",
        event: EMAIL_CAMPAIGN_SEND_EVENT,
        payload: { campaign: campaign.publicId, recipient: r.email },
        dedupeKey: `email_campaign:${campaign.publicId}:${r.email.toLowerCase()}`,
      },
      now,
      sql`EXISTS (SELECT 1 FROM ${emailCampaigns} WHERE ${emailCampaigns.id} = ${campaign.id} AND ${emailCampaigns.status} = 'draft')`,
    ),
  )
  // Chunked enqueues keep each atomic batch under DB limits; a failure between chunks is safe to retry since the draft-status guard and dedupeKey skip already-enqueued rows.
  for (let i = 0; i < statements.length; i += 200) {
    await p.atomic(statements.slice(i, i + 200))
  }
  await p.atomic([
    campaignAuditStatement(
      p.db,
      audit,
      {
        action: "emailCampaigns:queue",
        publicId: campaign.publicId,
        before: { status: "draft" },
        after: { status: "queued", recipientCount: recipients.length },
      },
      now,
      sql`EXISTS (SELECT 1 FROM ${emailCampaigns} WHERE ${emailCampaigns.id} = ${campaign.id} AND ${emailCampaigns.status} = 'draft')`,
    ),
    sqlStatement(
      sql`UPDATE ${emailCampaigns} SET status = 'queued', recipient_count = ${recipients.length},
          updated_at = ${now}
        WHERE ${emailCampaigns.id} = ${campaign.id} AND ${emailCampaigns.status} = 'draft'`,
    ),
  ])
  const [updated] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.id, campaign.id))
    .limit(1)
  const counts = updated
    ? (await deliveryCountsByCampaign(p, [updated.publicId])).get(updated.publicId)
    : undefined
  const view = updated
    ? toCampaignView(updated, counts)
    : {
        publicId: campaign.publicId,
        name: campaign.name,
        subject: campaign.subject,
        body: campaign.body,
        status: "queued" as const,
        recipientCount: recipients.length,
        pendingCount: 0,
        sentCount: 0,
        failedCount: 0,
        createdAt: campaign.createdAt,
        updatedAt: now,
      }
  return { campaign: view, queued: recipients.length }
}
