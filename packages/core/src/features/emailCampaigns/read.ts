import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { customerGroups, emailCampaigns, outbox } from "@openmers/db"
import { and, desc, eq, getTableColumns, type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../lib/like"
import {
  type CampaignRef,
  EmailCampaignError,
  type EmailCampaignPlatform,
  type EmailCampaignView,
} from "./types"

type StoredCampaign = typeof emailCampaigns.$inferSelect
export type CampaignRow = StoredCampaign & {
  groupPublicId: string | null
  groupName: string | null
}
type P = Pick<EmailCampaignPlatform, "db">

/** What a campaign says; one from before the parts is a single text. */
export const blocksOf = (row: Pick<StoredCampaign, "blocks" | "body">) =>
  (row.blocks as MessageBlock[] | null) ?? [{ type: "text" as const, html: row.body }]

/** Queued for later and not started yet; it can still go back to being a draft. */
export const isWaiting = (row: StoredCampaign) =>
  row.status === "queued" &&
  row.scheduledAt !== null &&
  row.queuedCount === 0 &&
  row.recipientCount > 0

export const EMAIL_CAMPAIGN_SEND_EVENT = "email_campaign.send"

/** `failed`: deliveries given up after every retry. */
export function toCampaignView(row: CampaignRow, failed = 0): EmailCampaignView {
  const stopped = row.stoppedAt !== null
  const pending =
    row.status === "draft" || stopped
      ? 0
      : Math.max(0, row.recipientCount - row.sentCount - row.skippedCount - failed)
  const done = row.status === "queued" && pending === 0 && row.queuedCount === row.recipientCount
  return {
    publicId: row.publicId,
    name: row.name,
    channel: row.channel,
    subject: row.subject,
    previewText: row.previewText,
    blocks: blocksOf(row),
    status: stopped ? "stopped" : isWaiting(row) ? "scheduled" : done ? "sent" : row.status,
    group:
      row.groupId === null
        ? null
        : { id: row.groupPublicId ?? String(row.groupId), name: row.groupName },
    scheduledAt: row.scheduledAt,
    recipientCount: row.recipientCount,
    pendingCount: pending,
    sentCount: row.sentCount,
    skippedCount: row.skippedCount,
    failedCount: failed,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

const selectCampaigns = (p: P) =>
  p.db
    .select({
      ...getTableColumns(emailCampaigns),
      groupPublicId: customerGroups.publicId,
      groupName: customerGroups.name,
    })
    .from(emailCampaigns)
    .leftJoin(customerGroups, eq(customerGroups.id, emailCampaigns.groupId))

export async function loadCampaign(p: P, ref: CampaignRef): Promise<CampaignRow> {
  const [row] = await selectCampaigns(p)
    .where(
      and(eq(emailCampaigns.publicId, ref.publicId), eq(emailCampaigns.channelId, ref.channelId)),
    )
    .limit(1)
  if (!row) throw new EmailCampaignError("NOT_FOUND", "campaign not found")
  return row
}

export async function getCampaign(p: P, ref: CampaignRef): Promise<EmailCampaignView> {
  const row = await loadCampaign(p, ref)
  const failed = await failedByCampaign(p, [row.publicId])
  return toCampaignView(row, failed.get(row.publicId))
}

async function failedByCampaign(p: P, publicIds: string[]): Promise<Map<string, number>> {
  if (publicIds.length === 0) return new Map()
  const campaign = sql<string>`json_extract(${outbox.payload}, '$.campaign')`
  const rows = await p.db
    .select({ campaign, failed: sql<number>`count(*)` })
    .from(outbox)
    .where(
      and(
        eq(outbox.status, "dead"),
        eq(outbox.event, EMAIL_CAMPAIGN_SEND_EVENT),
        sql`${campaign} IN (SELECT value FROM json_each(${JSON.stringify(publicIds)}))`,
      ),
    )
    .groupBy(campaign)
  return new Map(rows.map((row) => [row.campaign, Number(row.failed)]))
}

/** The newest campaigns of the shop. */
export async function listCampaigns(
  p: P,
  input: { channelId: number; q?: string },
): Promise<EmailCampaignView[]> {
  const filters: SQL[] = [eq(emailCampaigns.channelId, input.channelId)]
  const term = input.q?.trim().slice(0, 100)
  if (term) {
    const pattern = `%${escapeLike(term)}%`
    filters.push(
      sql`(${emailCampaigns.name} LIKE ${pattern} ESCAPE '\\'
        OR ${emailCampaigns.subject} LIKE ${pattern} ESCAPE '\\')`,
    )
  }
  const rows = await selectCampaigns(p)
    .where(and(...filters))
    .orderBy(desc(emailCampaigns.createdAt), desc(emailCampaigns.id))
    .limit(200)
  const failed = await failedByCampaign(
    p,
    rows.filter((row) => row.status !== "draft").map((row) => row.publicId),
  )
  return rows.map((row) => toCampaignView(row, failed.get(row.publicId)))
}
