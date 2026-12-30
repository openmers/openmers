import type { MessageBlock } from "@openmers/contract/messageBlocks"
import {
  automationMessages,
  automationRuns,
  automationSends,
  automations,
  customers,
} from "@openmers/db"
import { and, eq, isNotNull, sql } from "drizzle-orm"
import type { JobHandler, JobHandlers } from "../../jobs/types"
import { type Platform, sqlStatement } from "../../platform"
import { consentPhone } from "../customers"
import { alreadyMailed, mailOnce, reachable } from "../emailCampaigns"
import {
  fillNames,
  type MessageScene,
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
import { automationRow, messageRows } from "./read"
import { AUTOMATION_PRIORITY, AUTOMATION_SEND_EVENT } from "./run"
import { type AutomationCtx, AutomationError, HOUR_MS, messageCampaign } from "./types"

const sendOne =
  (delivery: DeliveryOptions): JobHandler =>
  async (job, { platform: p, now }) => {
    const { message: messageId, run: runId } = job.payload
    if (typeof messageId !== "number" || typeof runId !== "number") return
    // Turned off or deleted, or the customer said no, while the message was waiting.
    const [found] = await p.db
      .select({ message: automationMessages, automation: automations, run: automationRuns })
      .from(automationMessages)
      .innerJoin(automations, eq(automations.id, automationMessages.automationId))
      .innerJoin(automationRuns, eq(automationRuns.automationId, automations.id))
      .where(
        and(
          eq(automationMessages.id, messageId),
          eq(automationMessages.active, true),
          eq(automationRuns.id, runId),
          isNotNull(automations.enabledAt),
        ),
      )
      .limit(1)
    if (!found || (await alreadyMailed(p, job.publicId))) return
    const { message, automation, run } = found
    const [customer] = await p.db
      .select({
        publicId: customers.publicId,
        email: customers.email,
        locale: customers.locale,
        firstName: customers.firstName,
        phone: message.channel === "email" ? sql<null>`NULL` : consentPhone(message.channel),
      })
      .from(customers)
      .where(
        reachable(p, automation.channelId, eq(customers.id, run.customerId), [message.channel]),
      )
      .limit(1)
    if (!customer) return
    const scene: MessageScene = {
      ...(await shopScene(p, automation.channelId, customer.locale)),
      firstName: customer.firstName ?? "",
      trigger: automation.trigger,
      about: run.about,
    }
    const blocks = message.blocks as MessageBlock[]
    const campaign = messageCampaign(message.id)
    const onSent =
      sqlStatement(sql`INSERT INTO "automation_sends" ("message_id", "run_id", "sent_at")
      VALUES (${message.id}, ${run.id}, ${now}) ON CONFLICT DO NOTHING`)
    if (message.channel === "whatsapp") {
      const { channelId } = automation
      // One that waited for Meta is a job of its own, so this is what tells that it went out.
      const [done] = await p.db
        .select({ at: automationSends.sentAt })
        .from(automationSends)
        .where(and(eq(automationSends.messageId, message.id), eq(automationSends.runId, run.id)))
        .limit(1)
      if (done) return
      const chat = await renderChat(p, blocks, scene, { urls: delivery.urls, campaign })
      const phone = customer.phone ?? ""
      // Meta may take a day; the consent is looked at again then.
      const onWait = enqueueStatement(
        p.db,
        {
          kind: "notify",
          event: AUTOMATION_SEND_EVENT,
          payload: job.payload,
          priority: AUTOMATION_PRIORITY,
          availableAt: now + HOUR_MS,
        },
        now,
      )
      await sendWhatsappOnce(p, { job, now, channelId, phone, chat, onSent, onWait })
      return
    }
    if (message.channel === "sms") {
      const { channelId } = automation
      const text = await smsFor(p, blocks, scene, delivery, {
        customer: customer.publicId,
        campaign,
      })
      const phone = customer.phone ?? ""
      await smsOnce(p, { job, now, channelId, phone, text, onSent }, delivery)
      return
    }
    await mailOnce(
      p,
      {
        job,
        now,
        type: "campaign",
        salesChannelId: automation.channelId,
        customer,
        subject: fillNames(message.subject, scene),
        html: await renderBlocks(p, blocks, scene, message.previewText),
        campaign,
        onSent,
      },
      delivery,
    )
  }

export const createAutomationHandlers = (delivery: DeliveryOptions): JobHandlers => ({
  [AUTOMATION_SEND_EVENT]: sendOne(delivery),
})

/** One saved message to one address (or number) of the admin's own. */
export async function sendAutomationTest(
  ctx: AutomationCtx,
  input: { id: string; message: string; recipient: string; phone?: string },
): Promise<{ status: "sent" | "failed"; error?: string }> {
  const { platform: p, channelId, delivery } = ctx
  const { recipient } = input
  const row = await automationRow(p, channelId, input.id)
  const message = (await messageRows(p, row.id)).find((one) => one.publicId === input.message)
  if (!message) throw new AutomationError("NOT_FOUND", "message not found")
  if (message.channel === "whatsapp") {
    const blocks = message.blocks as MessageBlock[]
    return sendWhatsappTest(p, channelId, input.phone, blocks, delivery.urls)
  }
  if (message.channel === "sms")
    return sendSmsTest(p, channelId, input.phone, message.blocks as MessageBlock[], delivery)
  const blocker = await marketingMailBlocker(p, channelId, delivery)
  if (blocker) throw new AutomationError("INVALID_STATE", blocker)
  const scene = await sampleScene(p, channelId)
  try {
    const html = await renderBlocks(p, message.blocks as MessageBlock[], scene, message.previewText)
    await sendMarketingMail(
      p,
      {
        salesChannelId: channelId,
        recipient,
        lang: undefined,
        subject: fillNames(message.subject, scene),
        html,
        idempotencyKey: `test_${crypto.randomUUID()}`,
      },
      delivery,
    )
    return { status: "sent" }
  } catch (error) {
    return { status: "failed", error: safeError(error, [recipient]) }
  }
}
