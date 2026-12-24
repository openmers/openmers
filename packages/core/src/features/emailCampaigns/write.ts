import { emailCampaigns } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { sqlStatement } from "../../platform"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { groupIdOf } from "./audience"
import { type CampaignAuditInfo, campaignAuditStatement } from "./audit"
import { getCampaign, loadCampaign } from "./read"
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

/** `group`: public id of the only customer group that gets it; null for everybody who agreed. */
export type CreateCampaignInput = Fields & {
  channelId: number
  group?: string | null
  now: number
}
export type UpdateCampaignInput = Partial<Fields> & { group?: string | null; now: number }

async function insertDraft(
  p: P,
  { now, ...input }: Fields & { channelId: number; groupId: number | null; now: number },
) {
  const [row] = await p.db
    .insert(emailCampaigns)
    .values({
      ...input,
      publicId: newPublicId(PUBLIC_ID_PREFIXES.email_campaigns),
      status: "draft",
      createdAt: now,
      updatedAt: now,
    })
    .returning({ publicId: emailCampaigns.publicId })
  if (!row) throw new Error("campaign insert returned no row")
  return getCampaign(p, { channelId: input.channelId, publicId: row.publicId })
}

export async function createCampaign(p: P, input: CreateCampaignInput): Promise<EmailCampaignView> {
  const fields = validateCampaignFields(input) as Fields
  const groupId = await groupIdOf(p, input.group ?? null)
  return insertDraft(p, { ...fields, groupId, channelId: input.channelId, now: input.now })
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
  const groupId = input.group === undefined ? existing.groupId : await groupIdOf(p, input.group)
  const [updated] = await p.db
    .update(emailCampaigns)
    .set({ ...fields, groupId, updatedAt: input.now })
    .where(and(eq(emailCampaigns.id, existing.id), eq(emailCampaigns.status, "draft")))
    .returning({ id: emailCampaigns.id })
  if (!updated) throw new EmailCampaignError("INVALID_STATE", "campaign was queued concurrently")
  return getCampaign(p, ref)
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
  const { subject, body, groupId, groupName } = source
  // A deleted group reaches nobody, so its copy starts over with everybody in view.
  const group = groupName === null ? null : groupId
  return insertDraft(p, { name, subject, body, groupId: group, channelId: ref.channelId, now })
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
