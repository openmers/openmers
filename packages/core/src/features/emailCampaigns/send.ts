import { emailCampaigns } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { JobHandler, JobHandlers } from "../../jobs/types"
import { sqlStatement } from "../../platform"
import {
  fillNames,
  renderBlocks,
  renderChat,
  sampleScene,
  sendSmsTest,
  shopScene,
  smsFor,
} from "../messages"
import {
  type DeliveryOptions,
  marketingMailBlocker,
  safeError,
  sendMarketingMail,
  smsOnce,
} from "../notify"
import { enqueueStatement } from "../outbox"
import { sendWhatsappOnce, sendWhatsappTest } from "../whatsapp"
import { alreadyMailed, mailOnce } from "./mailOnce"
import { blocksOf, EMAIL_CAMPAIGN_SEND_EVENT, loadCampaign } from "./read"
import { campaignRecipient, campaignRecipientsAfter } from "./recipients"
import { type CampaignRef, type CampaignSendPlatform, EmailCampaignError } from "./types"

export const EMAIL_CAMPAIGN_FANOUT_EVENT = "email_campaign.fanout"
/** After order mail (0) and shop events (1), so a big campaign holds nobody's order mail up. */
export const CAMPAIGN_PRIORITY = 2
/** Messages handed out per minute: slow enough for the limits of the usual mail services. */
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
    if (await alreadyMailed(p, job.publicId)) return
    const count = (column: "sent_count" | "skipped_count") =>
      sqlStatement(sql`UPDATE ${emailCampaigns} SET ${sql.raw(column)} = ${sql.raw(column)} + 1
        WHERE ${emailCampaigns.id} = ${campaign.id}`)

    const customer = await campaignRecipient(p, { ...campaign, now }, job.payload.customer)
    if (!customer) {
      await p.atomic([count("skipped_count")])
      return
    }
    const scene = {
      ...(await shopScene(p, campaign.channelId, customer.locale)),
      firstName: customer.firstName ?? "",
      trigger: "",
      about: null,
    }
    if (campaign.channel === "whatsapp") {
      const { channelId } = campaign
      const links = { urls: delivery.urls, campaign: campaign.name }
      await sendWhatsappOnce(p, {
        job,
        channelId,
        now,
        phone: customer.phone ?? "",
        chat: await renderChat(p, blocksOf(campaign), scene, links),
        onSent: count("sent_count"),
      })
      return
    }
    if (campaign.channel === "sms") {
      const { channelId } = campaign
      const about = { customer: customer.publicId, campaign: campaign.name }
      const text = await smsFor(p, blocksOf(campaign), scene, delivery, about)
      const sms = { job, now, channelId, phone: customer.phone ?? "", text }
      await smsOnce(
        p,
        { ...sms, onSent: count("sent_count"), onRefused: count("skipped_count") },
        delivery,
      )
      return
    }
    await mailOnce(
      p,
      {
        job,
        now,
        type: "campaign",
        salesChannelId: campaign.channelId,
        customer,
        subject: fillNames(campaign.subject, scene),
        html: await renderBlocks(p, blocksOf(campaign), scene, campaign.previewText),
        campaign: campaign.name,
        onSent: count("sent_count"),
      },
      delivery,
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
  /** The admin's own address, and a number for a campaign on WhatsApp or by SMS. */
  to: { email: string; phone?: string },
  delivery: DeliveryOptions,
): Promise<{ status: "sent" | "failed"; error?: string }> {
  const campaign = await loadCampaign(p, ref)
  const recipient = to.email
  if (campaign.channel === "whatsapp")
    return sendWhatsappTest(p, ref.channelId, to.phone, blocksOf(campaign), delivery.urls)
  if (campaign.channel === "sms")
    return sendSmsTest(p, ref.channelId, to.phone, blocksOf(campaign), delivery)
  const blocker = await marketingMailBlocker(p, ref.channelId, delivery)
  if (blocker) throw new EmailCampaignError("INVALID_STATE", blocker)
  const scene = await sampleScene(p, ref.channelId)
  try {
    await sendMarketingMail(
      p,
      {
        salesChannelId: ref.channelId,
        recipient,
        lang: undefined,
        subject: fillNames(campaign.subject, scene),
        html: await renderBlocks(p, blocksOf(campaign), scene, campaign.previewText),
        idempotencyKey: `test_${crypto.randomUUID()}`,
      },
      delivery,
    )
    return { status: "sent" }
  } catch (error) {
    return { status: "failed", error: safeError(error, [recipient]) }
  }
}
