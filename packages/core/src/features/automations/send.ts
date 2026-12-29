import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { automationMessages, automationRuns, automations, channels, customers } from "@openmers/db"
import { and, eq, isNotNull, sql } from "drizzle-orm"
import type { JobHandler, JobHandlers } from "../../jobs/types"
import { type Platform, sqlStatement } from "../../platform"
import { alreadyMailed, mailOnce, reachable } from "../emailCampaigns"
import {
  type DeliveryOptions,
  marketingMailBlocker,
  previewMarketingMail,
  safeError,
  sendMarketingMail,
} from "../notify"
import { checkedBlocks } from "./check"
import { automationRow, messageRows } from "./read"
import { fillNames, type MessageScene, renderBlocks } from "./render"
import { AUTOMATION_SEND_EVENT } from "./run"
import { type AutomationCtx, AutomationError, messageCampaign } from "./types"

/** The shop a message is written for, in the customer's language when the shop speaks it. */
async function shopScene(p: Pick<Platform, "db">, channelId: number, locale: string | null) {
  const [channel] = await p.db
    .select({ name: channels.statementName, lang: channels.defaultLang, langs: channels.langs })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  if (!channel) throw new AutomationError("NOT_FOUND", "sales channel not found")
  const langs = channel.langs as string[]
  const lang = langs.find((one) => one === locale) ?? channel.lang
  return { channelId, lang, defaultLang: channel.lang, shopName: channel.name ?? "" }
}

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
      .select({ email: customers.email, locale: customers.locale, firstName: customers.firstName })
      .from(customers)
      .where(reachable(p, automation.channelId, eq(customers.id, run.customerId)))
      .limit(1)
    if (!customer) return
    const scene: MessageScene = {
      ...(await shopScene(p, automation.channelId, customer.locale)),
      firstName: customer.firstName ?? "",
      trigger: automation.trigger,
      about: run.about,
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
        html: await renderBlocks(p, message.blocks as MessageBlock[], scene, message.previewText),
        campaign: messageCampaign(message.id),
        onSent: sqlStatement(sql`INSERT INTO "automation_sends" ("message_id", "run_id", "sent_at")
          VALUES (${message.id}, ${run.id}, ${now}) ON CONFLICT DO NOTHING`),
      },
      delivery,
    )
  }

export const createAutomationHandlers = (delivery: DeliveryOptions): JobHandlers => ({
  [AUTOMATION_SEND_EVENT]: sendOne(delivery),
})

const SAMPLE = { firstName: "Ada", about: null, sample: true }

/** Parts as they would arrive, in the shop's layout, with products standing for the customer's own. */
export async function renderMessage(
  p: Pick<Platform, "db" | "batch" | "storage">,
  channelId: number,
  blocks: readonly MessageBlock[],
  urls: DeliveryOptions["urls"],
): Promise<string> {
  const scene = { ...(await shopScene(p, channelId, null)), ...SAMPLE, trigger: "" }
  const html = await renderBlocks(p, checkedBlocks(blocks), scene)
  return previewMarketingMail(p, { salesChannelId: channelId, html }, urls)
}

/** One saved message to one address of the admin's own. */
export async function sendAutomationTest(
  ctx: AutomationCtx,
  input: { id: string; message: string; recipient: string },
): Promise<{ status: "sent" | "failed"; error?: string }> {
  const { platform: p, channelId, delivery } = ctx
  const { recipient } = input
  const row = await automationRow(p, channelId, input.id)
  const message = (await messageRows(p, row.id)).find((one) => one.publicId === input.message)
  if (!message) throw new AutomationError("NOT_FOUND", "message not found")
  const blocker = await marketingMailBlocker(p, channelId, delivery)
  if (blocker) throw new AutomationError("INVALID_STATE", blocker)
  const scene = { ...(await shopScene(p, channelId, null)), ...SAMPLE, trigger: row.trigger }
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
