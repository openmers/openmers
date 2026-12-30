import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { whatsappSends } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { z } from "zod"
import { errorReason } from "../../lib/errorReason"
import type { AtomicStatement, Platform } from "../../platform"
import { type ChatMessage, renderChat, sampleScene } from "../messages"
import { type DeliveryOptions, maskRecipient, safeError } from "../notify"
import { approvalOf, whatsappBlocker } from "./approval"
import { whatsappAccount } from "./connection"
import { graph } from "./graph"
import { templateMessage } from "./template"
import { WhatsappError, type WhatsappPlatform } from "./types"

export type ChatDelivery = {
  /** The outbox job; a second run of it sends nothing twice. */
  job: { publicId: string }
  channelId: number
  /** E.164. */
  phone: string
  chat: ChatMessage
  now: number
  /** Written together with the mark that it went out. */
  onSent: AtomicStatement
  /** Written instead of sending while Meta still looks at the text. */
  onWait?: AtomicStatement
}

const accepted = z.object({ messages: z.array(z.object({ id: z.string() })).min(1) })

async function sendChat(
  p: WhatsappPlatform,
  channelId: number,
  phone: string,
  chat: ChatMessage,
): Promise<string | null> {
  const { token, phoneId } = await whatsappAccount(p, channelId)
  const body = await templateMessage(chat, phone)
  const sent = await graph(p, token, `${phoneId}/messages`, accepted, { method: "POST", body })
  return sent.messages[0]?.id ?? null
}

/** One message for one outbox job: sent, logged and counted; a failure is logged and retried. */
export async function sendWhatsappOnce(p: WhatsappPlatform, message: ChatDelivery): Promise<void> {
  const { job, channelId, phone, chat, now } = message
  const [known] = await p.db
    .select({ status: whatsappSends.status })
    .from(whatsappSends)
    .where(eq(whatsappSends.outboxPublicId, job.publicId))
    .limit(1)
  if (known && known.status !== "failed") return
  const log = (result: { status: "sent" | "failed"; providerId?: string; error?: string }) => {
    const { status, providerId = null, error = null } = result
    return p.db
      .insert(whatsappSends)
      .values({
        channelId,
        outboxPublicId: job.publicId,
        recipient: maskRecipient(phone),
        status,
        providerId,
        error,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: whatsappSends.outboxPublicId,
        set: { status, providerId, error },
        setWhere: sql`${whatsappSends.status} = 'failed'`,
      })
      .toSQL()
  }
  let providerId: string | null
  try {
    const { state } = await approvalOf(p, channelId, chat, now)
    if (state === "pending" && message.onWait) {
      await p.atomic([message.onWait])
      return
    }
    if (state !== "approved")
      throw new WhatsappError("INVALID_STATE", "Meta has not approved the WhatsApp message")
    providerId = await sendChat(p, channelId, phone, chat)
  } catch (error) {
    const reason = safeError(error, [phone, phone.slice(1)])
    await p.atomic([log({ status: "failed", error: reason })])
    throw new Error(reason)
  }
  // The message is out: a failed write must not fail the job, or the retry would send it again.
  await p
    .atomic([log({ status: "sent", providerId: providerId ?? undefined }), message.onSent])
    .catch((error) =>
      console.warn(`[whatsapp] sent mark failed for ${job.publicId}: ${errorReason(error)}`),
    )
}

/** One message to a number of the admin's own, to see how it looks. */
export async function sendWhatsappTest(
  p: WhatsappPlatform & Pick<Platform, "batch" | "storage">,
  channelId: number,
  phone: string | undefined,
  blocks: readonly MessageBlock[],
  urls: DeliveryOptions["urls"],
  now = Date.now(),
): Promise<{ status: "sent" | "failed"; error?: string }> {
  if (!phone) throw new WhatsappError("INVALID_INPUT", "enter a phone number with its country code")
  const blocker = await whatsappBlocker(p, channelId, [blocks], { urls, now })
  if (blocker) throw new WhatsappError("INVALID_STATE", blocker)
  try {
    const chat = await renderChat(p, blocks, await sampleScene(p, channelId), { urls })
    await sendChat(p, channelId, phone, chat)
    return { status: "sent" }
  } catch (error) {
    return { status: "failed", error: safeError(error, [phone, phone.slice(1)]) }
  }
}
