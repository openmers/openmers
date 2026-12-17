import { emailCampaigns } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { toCampaignView } from "./read"
import {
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

export async function deleteCampaign(
  p: Pick<EmailCampaignPlatform, "db">,
  publicId: string,
): Promise<void> {
  const [existing] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.publicId, publicId))
    .limit(1)
  if (!existing) throw new EmailCampaignError("NOT_FOUND", "campaign not found")
  if (existing.status !== "draft")
    throw new EmailCampaignError("INVALID_STATE", "only draft campaigns can be deleted")
  await p.db
    .delete(emailCampaigns)
    .where(and(eq(emailCampaigns.id, existing.id), eq(emailCampaigns.status, "draft")))
}
