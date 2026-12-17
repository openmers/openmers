import { emailCampaigns, outbox } from "@openmers/db"
import { and, desc, eq, inArray, type SQL, sql } from "drizzle-orm"
import { EmailCampaignError, type EmailCampaignPlatform, type EmailCampaignView } from "./types"

export type ListCampaignsInput = { q?: string }

/** `%` and `_` in user input are literals; the query always binds them as parameters. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

export type CampaignDeliveryCounts = {
  pendingCount: number
  sentCount: number
  failedCount: number
}

const NO_COUNTS: CampaignDeliveryCounts = { pendingCount: 0, sentCount: 0, failedCount: 0 }

export function toCampaignView(
  row: typeof emailCampaigns.$inferSelect,
  counts: CampaignDeliveryCounts = NO_COUNTS,
): EmailCampaignView {
  return {
    publicId: row.publicId,
    name: row.name,
    subject: row.subject,
    body: row.body,
    status: row.status,
    recipientCount: row.recipientCount,
    ...counts,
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
  const counts = await deliveryCountsByCampaign(p, [row.publicId])
  return toCampaignView(row, counts.get(row.publicId))
}

type CountRow = { campaign: string; pending: number; sent: number; failed: number }

export async function deliveryCountsByCampaign(
  p: Pick<EmailCampaignPlatform, "db">,
  publicIds: string[],
): Promise<Map<string, CampaignDeliveryCounts>> {
  const out = new Map<string, CampaignDeliveryCounts>()
  if (publicIds.length === 0) return out
  const campaign = sql<string>`json_extract(${outbox.payload}, '$.campaign')`
  const rows = (await p.db
    .select({
      campaign,
      pending: sql<number>`sum(case when ${outbox.status} in ('pending', 'sending') then 1 else 0 end)`,
      sent: sql<number>`sum(case when ${outbox.status} = 'sent' then 1 else 0 end)`,
      failed: sql<number>`sum(case when ${outbox.status} in ('failed', 'dead') then 1 else 0 end)`,
    })
    .from(outbox)
    .where(sql`${outbox.event} = 'email_campaign.send' and ${inArray(campaign, publicIds)}`)
    .groupBy(campaign)) as CountRow[]
  for (const row of rows) {
    out.set(row.campaign, {
      pendingCount: Number(row.pending),
      sentCount: Number(row.sent),
      failedCount: Number(row.failed),
    })
  }
  return out
}

export async function listCampaigns(
  p: Pick<EmailCampaignPlatform, "db">,
  input: ListCampaignsInput = {},
): Promise<EmailCampaignView[]> {
  const filters: SQL[] = []
  const term = input.q?.trim().slice(0, 100)
  if (term) {
    const pattern = `%${escapeLike(term)}%`
    filters.push(
      sql`(${emailCampaigns.name} LIKE ${pattern} ESCAPE '\\'
        OR ${emailCampaigns.subject} LIKE ${pattern} ESCAPE '\\')`,
    )
  }
  const rows = await p.db
    .select()
    .from(emailCampaigns)
    .where(and(...filters))
    .orderBy(desc(emailCampaigns.createdAt), desc(emailCampaigns.id))
  const counts = await deliveryCountsByCampaign(
    p,
    rows.map((row) => row.publicId),
  )
  return rows.map((row) => toCampaignView(row, counts.get(row.publicId)))
}
