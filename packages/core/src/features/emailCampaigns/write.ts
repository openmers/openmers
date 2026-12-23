import { emailCampaigns } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { sqlStatement } from "../../platform"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { type CampaignAuditInfo, campaignAuditStatement } from "./audit"
import { loadCampaign, toCampaignView } from "./read"
import {
  CAMPAIGN_LIMITS,
  type CampaignRef,
  EmailCampaignError,
  type EmailCampaignPlatform,
  type EmailCampaignView,
  validateCampaignFields,
} from "./types"

type P = Pick<EmailCampaignPlatform, "db">
type Fields = { name: string; subject: string; body: string }

export type CreateCampaignInput = Fields & { channelId: number; now: number }
export type UpdateCampaignInput = Partial<Fields> & { now: number }

async function insertDraft(p: P, { now, ...input }: CreateCampaignInput) {
  const [row] = await p.db
    .insert(emailCampaigns)
    .values({
      ...input,
      publicId: newPublicId(PUBLIC_ID_PREFIXES.email_campaigns),
      status: "draft",
      createdAt: now,
      updatedAt: now,
    })
    .returning()
  if (!row) throw new Error("campaign insert returned no row")
  return toCampaignView(row)
}

export async function createCampaign(p: P, input: CreateCampaignInput): Promise<EmailCampaignView> {
  const fields = validateCampaignFields(input) as Fields
  return insertDraft(p, { ...fields, channelId: input.channelId, now: input.now })
}

export async function updateCampaign(
  p: P,
  ref: CampaignRef,
  input: UpdateCampaignInput,
): Promise<EmailCampaignView> {
  const fields = validateCampaignFields(input)
  const existing = await loadCampaign(p, ref)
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
  p: P,
  ref: CampaignRef,
  now: number,
): Promise<EmailCampaignView> {
  const source = await loadCampaign(p, ref)
  const suffix = " (copy)"
  const name = `${source.name.slice(0, CAMPAIGN_LIMITS.name - suffix.length).trimEnd()}${suffix}`
  const { subject, body } = source
  return insertDraft(p, { name, subject, body, channelId: ref.channelId, now })
}

export async function deleteCampaign(
  p: Pick<EmailCampaignPlatform, "atomic" | "db">,
  ref: CampaignRef,
  audit?: CampaignAuditInfo & { now?: number },
): Promise<void> {
  const existing = await loadCampaign(p, ref)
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
        ...ref,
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
