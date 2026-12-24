import { notificationLog } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { OutboxJob } from "../../jobs/types"
import { errorReason } from "../../lib/errorReason"
import type { AtomicStatement } from "../../platform"
import { type DeliveryOptions, logStatement, safeError, sendMarketingMail } from "../notify"
import type { CampaignSendPlatform } from "./types"

/** The job ran before and its mail went out. */
export async function alreadyMailed(
  p: Pick<CampaignSendPlatform, "db">,
  jobPublicId: string,
): Promise<boolean> {
  const [logged] = await p.db
    .select({ status: notificationLog.status })
    .from(notificationLog)
    .where(eq(notificationLog.outboxPublicId, jobPublicId))
    .limit(1)
  return logged?.status === "sent"
}

/** One marketing mail for one outbox job: sent, logged and counted; a failure is logged and retried. */
export async function mailOnce(
  p: CampaignSendPlatform,
  mail: {
    job: Pick<OutboxJob, "publicId">
    now: number
    /** Kind of mail in the notification log. */
    type: string
    salesChannelId: number
    customer: { email: string; locale: string | null }
    subject: string
    html: string
    /** Name in the links to the shop. */
    campaign: string
    onSent: AtomicStatement
  },
  delivery: DeliveryOptions,
): Promise<void> {
  const { salesChannelId, now } = mail
  const recipient = mail.customer.email.trim()
  const log = {
    type: mail.type,
    channel: "email" as const,
    salesChannelId,
    recipient,
    outboxPublicId: mail.job.publicId,
    now,
  }
  let providerId: string | null
  try {
    const sent = await sendMarketingMail(
      p,
      {
        salesChannelId,
        recipient,
        lang: mail.customer.locale,
        subject: mail.subject,
        html: mail.html,
        campaign: mail.campaign,
        idempotencyKey: mail.job.publicId,
      },
      delivery,
    )
    providerId = sent.providerId
  } catch (error) {
    const reason = safeError(error, [recipient])
    await p.atomic([logStatement(p, { ...log, status: "failed", providerId: null, error: reason })])
    throw new Error(reason)
  }
  // The mail is out: a failed write must not fail the job, or the retry would send it again.
  await p
    .atomic([logStatement(p, { ...log, status: "sent", providerId, error: null }), mail.onSent])
    .catch((error) =>
      console.warn(`[campaign] sent mark failed for ${mail.job.publicId}: ${errorReason(error)}`),
    )
}
