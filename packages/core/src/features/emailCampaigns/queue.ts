import { customerConsentState, customers, emailCampaigns } from "@openmers/db"
import { and, eq, isNull, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { enqueueStatement } from "../outbox"
import { toCampaignView } from "./read"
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
): Promise<QueueCampaignResult> {
  const [campaign] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.publicId, publicId))
    .limit(1)
  if (!campaign) throw new EmailCampaignError("NOT_FOUND", "campaign not found")
  if (campaign.status !== "draft")
    throw new EmailCampaignError("INVALID_STATE", "only draft campaigns can be queued")

  const recipients = await p.db
    .select({ email: customers.email })
    .from(customers)
    .innerJoin(customerConsentState, eq(customerConsentState.customerId, customers.id))
    .where(
      and(
        eq(customers.state, "active"),
        isNull(customers.emailBouncedAt),
        isNull(customers.mergedInto),
        eq(customerConsentState.channel, "email"),
        eq(customerConsentState.purpose, "marketing"),
        eq(customerConsentState.status, "granted"),
      ),
    )
    .orderBy(customers.id)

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
  statements.push(
    sqlStatement(
      sql`UPDATE ${emailCampaigns} SET status = 'queued', recipient_count = ${recipients.length},
          updated_at = ${now}
        WHERE ${emailCampaigns.id} = ${campaign.id} AND ${emailCampaigns.status} = 'draft'`,
    ),
  )
  await p.atomic(statements)
  const [updated] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.id, campaign.id))
    .limit(1)
  const view = updated
    ? toCampaignView(updated)
    : {
        publicId: campaign.publicId,
        name: campaign.name,
        subject: campaign.subject,
        body: campaign.body,
        status: "queued" as const,
        recipientCount: recipients.length,
        createdAt: campaign.createdAt,
        updatedAt: now,
      }
  return { campaign: view, queued: recipients.length }
}
