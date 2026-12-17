import { emailCampaigns } from "@openmers/db"
import { desc, eq } from "drizzle-orm"
import { EmailCampaignError, type EmailCampaignPlatform, type EmailCampaignView } from "./types"

export function toCampaignView(row: typeof emailCampaigns.$inferSelect): EmailCampaignView {
  return {
    publicId: row.publicId,
    name: row.name,
    subject: row.subject,
    body: row.body,
    status: row.status,
    recipientCount: row.recipientCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function getCampaign(
  p: Pick<EmailCampaignPlatform, "db">,
  publicId: string,
): Promise<EmailCampaignView> {
  const [row] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.publicId, publicId))
    .limit(1)
  if (!row) throw new EmailCampaignError("NOT_FOUND", "campaign not found")
  return toCampaignView(row)
}

export async function listCampaigns(
  p: Pick<EmailCampaignPlatform, "db">,
): Promise<EmailCampaignView[]> {
  const rows = await p.db
    .select()
    .from(emailCampaigns)
    .orderBy(desc(emailCampaigns.createdAt), desc(emailCampaigns.id))
  return rows.map(toCampaignView)
}
