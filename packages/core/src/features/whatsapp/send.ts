import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { whatsappSends } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { errorReason } from "../../lib/errorReason"
import type { AtomicStatement, Platform } from "../../platform"
import { renderChat, sampleScene } from "../messages"
import { type DeliveryOptions, maskRecipient, safeError } from "../notify"
import { whatsappBlocker, whatsappServer } from "./connection"
import { hasWhatsapp, sendChat } from "./server"
import { WhatsappError, type WhatsappPlatform } from "./types"

export type ChatDelivery = {
  /** The outbox job; a second run of it sends nothing twice. */
  job: { publicId: string }
  channelId: number
  /** E.164. */
  phone: string
  text: string
  image: string | null
  now: number
  /** Written together with the mark that it went out. */
  onSent: AtomicStatement
  /** Written when nobody uses WhatsApp with this number. */
  onMissing?: AtomicStatement
}

/** One message for one outbox job: sent, logged and counted; a failure is logged and retried. */
export async function sendWhatsappOnce(p: WhatsappPlatform, message: ChatDelivery): Promise<void> {
  const { job, channelId, phone, now } = message
  const [known] = await p.db
    .select({ status: whatsappSends.status })
    .from(whatsappSends)
    .where(eq(whatsappSends.outboxPublicId, job.publicId))
    .limit(1)
  if (known && known.status !== "failed") return
  const log = (
    status: "sent" | "failed" | "no_account",
    more: { providerId?: string | null; error?: string } = {},
  ) => {
    const result = { status, providerId: more.providerId ?? null, error: more.error ?? null }
    return p.db
      .insert(whatsappSends)
      .values({
        channelId,
        outboxPublicId: job.publicId,
        recipient: maskRecipient(phone),
        ...result,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: whatsappSends.outboxPublicId,
        set: result,
        setWhere: sql`${whatsappSends.status} = 'failed'`,
      })
      .toSQL()
  }
  let providerId: string | null
  try {
    const { server, sessionId } = await whatsappServer(p, channelId)
    if (!(await hasWhatsapp(p, server, sessionId, phone))) {
      await p.atomic([log("no_account"), ...(message.onMissing ? [message.onMissing] : [])])
      return
    }
    providerId = (await sendChat(p, server, sessionId, message)).providerId
  } catch (error) {
    const reason = safeError(error, [phone, phone.slice(1)])
    await p.atomic([log("failed", { error: reason })])
    throw new Error(reason)
  }
  // The message is out: a failed write must not fail the job, or the retry would send it again.
  await p
    .atomic([log("sent", { providerId }), message.onSent])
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
): Promise<{ status: "sent" | "failed"; error?: string }> {
  if (!phone) throw new WhatsappError("INVALID_INPUT", "enter a phone number with its country code")
  const blocker = await whatsappBlocker(p, channelId, urls)
  if (blocker) throw new WhatsappError("INVALID_STATE", blocker)
  try {
    const { server, sessionId } = await whatsappServer(p, channelId)
    if (!(await hasWhatsapp(p, server, sessionId, phone)))
      return { status: "failed", error: "nobody uses WhatsApp with this number" }
    const message = await renderChat(p, blocks, await sampleScene(p, channelId), { urls })
    await sendChat(p, server, sessionId, { phone, ...message })
    return { status: "sent" }
  } catch (error) {
    return { status: "failed", error: safeError(error, [phone, phone.slice(1)]) }
  }
}
