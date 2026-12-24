import { emailAutomations } from "@openmers/db"
import { eq, isNotNull, sql } from "drizzle-orm"
import type { JobHandler, JobHandlers } from "../../jobs/types"
import { type Platform, sqlStatement } from "../../platform"
import {
  alreadyMailed,
  type CampaignSendPlatform,
  campaignRecipient,
  EmailCampaignError,
  mailOnce,
} from "../emailCampaigns"
import { type DeliveryOptions, marketingMailBlocker, safeError, sendMarketingMail } from "../notify"
import { enqueueStatement } from "../outbox"
import { dueCustomers } from "./due"
import { getAutomation } from "./read"
import type { AutomationKind } from "./types"

export const EMAIL_AUTOMATION_SEND_EVENT = "email_automation.send"
/** Like campaigns: after order mail and shop events. */
const PRIORITY = 2
/** Mails per automation and run; the rest follow in the next run. */
const PAGE = 100

/** Hands the mails whose time has come to the outbox; returns how many. */
export async function runEmailAutomations(
  p: Pick<Platform, "db" | "atomic">,
  now: number,
): Promise<number> {
  const active = await p.db
    .select()
    .from(emailAutomations)
    .where(isNotNull(emailAutomations.enabledAt))
  let handed = 0
  for (const automation of active) {
    const enabledAt = automation.enabledAt ?? now
    const due = await dueCustomers(p, { ...automation, enabledAt }, now, PAGE)
    if (due.length === 0) continue
    await p.atomic(
      due.flatMap(({ id, publicId, anchor }) => [
        // The job first: its guard reads the mark the next statement sets.
        enqueueStatement(
          p.db,
          {
            kind: "notify",
            event: EMAIL_AUTOMATION_SEND_EVENT,
            payload: { automation: automation.id, customer: publicId },
            priority: PRIORITY,
          },
          now,
          sql`NOT EXISTS (SELECT 1 FROM "email_automation_sends" WHERE "automation_id" = ${automation.id}
            AND "customer_id" = ${id} AND "anchor" = ${anchor})`,
        ),
        sqlStatement(sql`INSERT INTO "email_automation_sends"
          ("automation_id", "customer_id", "anchor", "created_at")
          VALUES (${automation.id}, ${id}, ${anchor}, ${now}) ON CONFLICT DO NOTHING`),
      ]),
    )
    handed += due.length
  }
  return handed
}

const sendOne =
  (delivery: DeliveryOptions): JobHandler =>
  async (job, { platform: p, now }) => {
    const { automation: id, customer: customerId } = job.payload
    if (typeof id !== "number" || typeof customerId !== "string") return
    const [automation] = await p.db
      .select()
      .from(emailAutomations)
      .where(eq(emailAutomations.id, id))
      .limit(1)
    // Turned off, or the customer said no, while the mail was waiting.
    if (!automation || automation.enabledAt === null) return
    if (await alreadyMailed(p, job.publicId)) return
    const { channelId, kind, subject, body } = automation
    const customer = await campaignRecipient(p, { channelId, groupId: null, now }, customerId)
    if (!customer) return
    await mailOnce(
      p,
      {
        job,
        now,
        type: "campaign",
        salesChannelId: channelId,
        customer,
        subject,
        html: body,
        campaign: kind,
        onSent: sqlStatement(sql`UPDATE ${emailAutomations} SET sent_count = sent_count + 1
          WHERE ${emailAutomations.id} = ${id}`),
      },
      delivery,
    )
  }

export const createAutomationHandlers = (delivery: DeliveryOptions): JobHandlers => ({
  [EMAIL_AUTOMATION_SEND_EVENT]: sendOne(delivery),
})

/** The saved mail to one address of the admin's own. */
export async function sendAutomationTest(
  p: CampaignSendPlatform,
  input: { channelId: number; kind: AutomationKind; recipient: string },
  delivery: DeliveryOptions,
): Promise<{ status: "sent" | "failed"; error?: string }> {
  const { channelId: salesChannelId, recipient } = input
  const blocker = await marketingMailBlocker(p, salesChannelId, delivery)
  if (blocker) throw new EmailCampaignError("INVALID_STATE", blocker)
  const { subject, body } = await getAutomation(p, salesChannelId, input.kind)
  const idempotencyKey = `test_${crypto.randomUUID()}`
  try {
    await sendMarketingMail(
      p,
      { salesChannelId, recipient, lang: undefined, subject, html: body, idempotencyKey },
      delivery,
    )
    return { status: "sent" }
  } catch (error) {
    return { status: "failed", error: safeError(error, [recipient]) }
  }
}
