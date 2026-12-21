import { emailCampaigns } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { sqlStatement } from "../../platform"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { type CampaignAuditInfo, campaignAuditStatement } from "./audit"
import { toCampaignView } from "./read"
import {
  CAMPAIGN_LIMITS,
  EmailCampaignError,
  type EmailCampaignPlatform,
  type EmailCampaignView,
  validateCampaignFields,
} from "./types"

export type CreateCampaignInput = { name: string; subject: string; body: string; now: number }
export type UpdateCampaignInput = {
  name?: string
  subject?: string
  body?: string
  now: number
}

export async function createCampaign(
  p: Pick<EmailCampaignPlatform, "db">,
  input: CreateCampaignInput,
): Promise<EmailCampaignView> {
  const fields = validateCampaignFields(input)
  const row = {
    publicId: newPublicId(PUBLIC_ID_PREFIXES.email_campaigns),
    name: fields.name as string,
    subject: fields.subject as string,
    body: fields.body as string,
    status: "draft" as const,
    recipientCount: 0,
    createdAt: input.now,
    updatedAt: input.now,
  }
  await p.db.insert(emailCampaigns).values(row)
  return {
    publicId: row.publicId,
    name: row.name,
    subject: row.subject,
    body: row.body,
    status: row.status,
    recipientCount: row.recipientCount,
    pendingCount: 0,
    sentCount: 0,
    failedCount: 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function updateCampaign(
  p: Pick<EmailCampaignPlatform, "db">,
  publicId: string,
  input: UpdateCampaignInput,
): Promise<EmailCampaignView> {
  const fields = validateCampaignFields(input)
  const [existing] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.publicId, publicId))
    .limit(1)
  if (!existing) throw new EmailCampaignError("NOT_FOUND", "campaign not found")
  if (existing.status !== "draft")
    throw new EmailCampaignError("INVALID_STATE", "only draft campaigns can be updated")
  const [updated] = await p.db
    .update(emailCampaigns)
    .set({ ...fields, updatedAt: input.now })
    .where(and(eq(emailCampaigns.id, existing.id), eq(emailCampaigns.status, "draft")))
    .returning()
  if (!updated) throw new EmailCampaignError("INVALID_STATE", "campaign was queued concurrently")
  return toCampaignView(updated)
}

/** Copies a campaign as a new draft with the same subject and body; recipients reset to 0. */
export async function duplicateCampaign(
  p: Pick<EmailCampaignPlatform, "db">,
  publicId: string,
  now: number,
): Promise<EmailCampaignView> {
  const [source] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.publicId, publicId))
    .limit(1)
  if (!source) throw new EmailCampaignError("NOT_FOUND", "campaign not found")
  const suffix = " (copy)"
  const name = `${source.name.slice(0, CAMPAIGN_LIMITS.name - suffix.length).trimEnd()}${suffix}`
  const row = {
    publicId: newPublicId(PUBLIC_ID_PREFIXES.email_campaigns),
    name,
    subject: source.subject,
    body: source.body,
    status: "draft" as const,
    recipientCount: 0,
    createdAt: now,
    updatedAt: now,
  }
  await p.db.insert(emailCampaigns).values(row)
  return { ...row, pendingCount: 0, sentCount: 0, failedCount: 0 }
}

export async function deleteCampaign(
  p: Pick<EmailCampaignPlatform, "atomic" | "db">,
  publicId: string,
  audit?: CampaignAuditInfo & { now?: number },
): Promise<void> {
  const [existing] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.publicId, publicId))
    .limit(1)
  if (!existing) throw new EmailCampaignError("NOT_FOUND", "campaign not found")
  if (existing.status !== "draft")
    throw new EmailCampaignError("INVALID_STATE", "only draft campaigns can be deleted")
  const draft = sql`EXISTS (SELECT 1 FROM ${emailCampaigns}
    WHERE ${emailCampaigns.id} = ${existing.id} AND ${emailCampaigns.status} = 'draft')`
  await p.atomic([
    campaignAuditStatement(
      p.db,
      audit,
      {
        action: "emailCampaigns:delete",
        publicId,
        before: { name: existing.name, status: existing.status },
      },
      audit?.now ?? Date.now(),
      draft,
    ),
    sqlStatement(
      sql`DELETE FROM ${emailCampaigns} WHERE ${emailCampaigns.id} = ${existing.id}
        AND ${emailCampaigns.status} = 'draft'`,
    ),
  ])
}
