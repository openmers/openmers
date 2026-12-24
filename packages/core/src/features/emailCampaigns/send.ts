import { emailCampaigns, notificationLog } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { JobHandler, JobHandlers } from "../../jobs/types"
import { errorReason } from "../../lib/errorReason"
import { sqlStatement } from "../../platform"
import {
  type DeliveryOptions,
  logStatement,
  marketingMailBlocker,
  safeError,
  sendMarketingMail,
} from "../notify"
import { enqueueStatement } from "../outbox"
import { EMAIL_CAMPAIGN_SEND_EVENT, loadCampaign } from "./read"
import { campaignRecipient, campaignRecipientsAfter } from "./recipients"
import { type CampaignRef, type CampaignSendPlatform, EmailCampaignError } from "./types"

export const EMAIL_CAMPAIGN_FANOUT_EVENT = "email_campaign.fanout"
/** After order mail (0) and shop events (1), so a big campaign holds nobody's order mail up. */
export const CAMPAIGN_PRIORITY = 2
/** Mails handed out per minute: slow enough for the limits of the usual mail services. */
export const CAMPAIGN_PAGE = 100
const MINUTE_MS = 60_000

async function queuedCampaign(p: CampaignSendPlatform, publicId: unknown) {
  if (typeof publicId !== "string") return
  const [row] = await p.db
    .select()
    .from(emailCampaigns)
    .where(eq(emailCampaigns.publicId, publicId))
    .limit(1)
  if (row?.status === "queued" && row.stoppedAt === null && row.channelId !== null)
    return { ...row, channelId: row.channelId }
}

/** Hands one page of recipients to the outbox and comes back a minute later for the next one. */
const fanOut: JobHandler = async (job, { platform: p, now }) => {
  const campaign = await queuedCampaign(p, job.payload.campaign)
  // A job left from a schedule that was taken back must not start the campaign early.
  if (!campaign || (job.payload.at ?? null) !== campaign.scheduledAt) return
  const page = await campaignRecipientsAfter(
    p,
    { ...campaign, now },
    campaign.queuedTo,
    CAMPAIGN_PAGE,
  )
  const last = page.length === CAMPAIGN_PAGE ? page.at(-1) : undefined
  // A job that runs twice finds the mark moved and hands nobody out again.
  const unmoved = sql`EXISTS (SELECT 1 FROM ${emailCampaigns} WHERE ${emailCampaigns.id} = ${campaign.id}
    AND ${emailCampaigns.queuedTo} = ${campaign.queuedTo}
    AND ${emailCampaigns.queuedCount} = ${campaign.queuedCount})`
  const enqueue = (event: string, payload: Record<string, unknown>, availableAt = now) =>
    enqueueStatement(
      p.db,
      { kind: "notify", event, payload, priority: CAMPAIGN_PRIORITY, availableAt },
      now,
      unmoved,
    )
  const queued = campaign.queuedCount + page.length
  await p.atomic([
    ...page.map((customer) =>
      enqueue(EMAIL_CAMPAIGN_SEND_EVENT, {
        campaign: campaign.publicId,
        customer: customer.publicId,
      }),
    ),
    ...(last
      ? [
          enqueue(
            EMAIL_CAMPAIGN_FANOUT_EVENT,
            { campaign: campaign.publicId, at: job.payload.at },
            now + MINUTE_MS,
          ),
        ]
      : []),
    // The last page knows the true number; until then the count taken at the start stands.
    sqlStatement(sql`UPDATE ${emailCampaigns} SET queued_count = ${queued},
        queued_to = ${page.at(-1)?.id ?? campaign.queuedTo},
        recipient_count = ${last ? campaign.recipientCount : queued}, updated_at = ${now}
      WHERE ${unmoved} AND ${emailCampaigns.id} = ${campaign.id}`),
  ])
}

const sendOne =
  (delivery: DeliveryOptions): JobHandler =>
  async (job, { platform: p, now }) => {
    const campaign = await queuedCampaign(p, job.payload.campaign)
    if (!campaign || typeof job.payload.customer !== "string") return
    const [logged] = await p.db
      .select({ status: notificationLog.status })
      .from(notificationLog)
      .where(eq(notificationLog.outboxPublicId, job.publicId))
      .limit(1)
    if (logged?.status === "sent") return
    const count = (column: "sent_count" | "skipped_count") =>
      sqlStatement(sql`UPDATE ${emailCampaigns} SET ${sql.raw(column)} = ${sql.raw(column)} + 1
        WHERE ${emailCampaigns.id} = ${campaign.id}`)

    const customer = await campaignRecipient(p, { ...campaign, now }, job.payload.customer)
    if (!customer) {
      await p.atomic([count("skipped_count")])
      return
    }
    const recipient = customer.email.trim()
    const log = {
      type: "campaign",
      channel: "email" as const,
      salesChannelId: campaign.channelId,
      recipient,
      outboxPublicId: job.publicId,
      now,
    }
    let providerId: string | null
    try {
      const sent = await sendMarketingMail(
        p,
        {
          salesChannelId: campaign.channelId,
          recipient,
          lang: customer.locale,
          subject: campaign.subject,
          html: campaign.body,
          campaign: campaign.name,
          idempotencyKey: job.publicId,
        },
        delivery,
      )
      providerId = sent.providerId
    } catch (error) {
      const reason = safeError(error, [recipient])
      await p.atomic([
        logStatement(p, { ...log, status: "failed", providerId: null, error: reason }),
      ])
      throw new Error(reason)
    }
    // The mail is out: a failed write must not fail the job, or the retry would send it again.
    await p
      .atomic([
        logStatement(p, { ...log, status: "sent", providerId, error: null }),
        count("sent_count"),
      ])
      .catch((error) =>
        console.warn(`[campaign] sent mark failed for ${job.publicId}: ${errorReason(error)}`),
      )
  }

export const createCampaignHandlers = (delivery: DeliveryOptions): JobHandlers => ({
  [EMAIL_CAMPAIGN_FANOUT_EVENT]: fanOut,
  [EMAIL_CAMPAIGN_SEND_EVENT]: sendOne(delivery),
})

/** The campaign as a recipient would see it, to one address of the admin's own. */
export async function sendCampaignTest(
  p: CampaignSendPlatform,
  ref: CampaignRef,
  recipient: string,
  delivery: DeliveryOptions,
): Promise<{ status: "sent" | "failed"; error?: string }> {
  const campaign = await loadCampaign(p, ref)
  const blocker = await marketingMailBlocker(p, ref.channelId, delivery)
  if (blocker) throw new EmailCampaignError("INVALID_STATE", blocker)
  try {
    await sendMarketingMail(
      p,
      {
        salesChannelId: ref.channelId,
        recipient,
        lang: undefined,
        subject: campaign.subject,
        html: campaign.body,
        idempotencyKey: `test_${crypto.randomUUID()}`,
      },
      delivery,
    )
    return { status: "sent" }
  } catch (error) {
    return { status: "failed", error: safeError(error, [recipient]) }
  }
}
