import type { MessageBlock } from "@openmers/contract/messageBlocks"
import type { Platform } from "../../platform"
import {
  type DeliveryOptions,
  marketingSmsBlocker,
  safeError,
  sendMarketingSms,
  stopLink,
} from "../notify"
import type { MessageScene } from "./render"
import { renderSms, smsCount, smsProblem } from "./renderSms"
import { sampleScene } from "./scene"
import { MessageError } from "./types"

/** The text for one customer, with the link that ends these messages. */
export async function smsFor(
  p: Platform,
  blocks: readonly MessageBlock[],
  scene: MessageScene,
  delivery: DeliveryOptions,
  { customer, campaign }: { customer: string; campaign?: string },
): Promise<string> {
  const stop = (await stopLink(p, scene.channelId, customer, delivery)) ?? ""
  return renderSms(p, blocks, scene, { urls: delivery.urls, campaign, stop })
}

/** Stands for a customer in a look and in a test; its link ends nobody's messages. */
const SAMPLE = "cus_0000000000"

const sample = async (
  p: Platform,
  channelId: number,
  blocks: readonly MessageBlock[],
  delivery: DeliveryOptions,
) => smsFor(p, blocks, await sampleScene(p, channelId), delivery, { customer: SAMPLE })

/** How a message looks as an SMS, what it is charged as and what is wrong with it. */
export async function previewSms(
  p: Platform,
  channelId: number,
  blocks: readonly MessageBlock[],
  delivery: DeliveryOptions,
): Promise<{ text: string; count: number; problem: string | null }> {
  const text = await sample(p, channelId, blocks, delivery)
  return { text, count: smsCount(text), problem: smsProblem(text) }
}

/** Why these messages cannot go out by SMS, in words for the admin; null when they can. */
export async function smsBlocker(
  p: Platform,
  channelId: number,
  messages: readonly (readonly MessageBlock[])[],
  delivery: DeliveryOptions,
  now: number,
): Promise<string | null> {
  const blocker = await marketingSmsBlocker(p, channelId, now, delivery)
  if (blocker) return blocker
  for (const blocks of messages) {
    const { problem } = await previewSms(p, channelId, blocks, delivery)
    if (problem) return problem
  }
  return null
}

/** One message to a number of the admin's own, to see how it looks. */
export async function sendSmsTest(
  p: Platform,
  channelId: number,
  phone: string | undefined,
  blocks: readonly MessageBlock[],
  delivery: DeliveryOptions,
): Promise<{ status: "sent" | "failed"; error?: string }> {
  if (!phone) throw new MessageError("INVALID_INPUT", "enter a phone number with its country code")
  const now = Date.now()
  const blocker = await smsBlocker(p, channelId, [blocks], delivery, now)
  if (blocker) throw new MessageError("INVALID_STATE", blocker)
  try {
    const text = await sample(p, channelId, blocks, delivery)
    const id = `test_${crypto.randomUUID()}`
    const sent = await sendMarketingSms(p, { channelId, phone, text, now, id }, delivery)
    return "rejected" in sent ? { status: "failed", error: sent.rejected } : { status: "sent" }
  } catch (error) {
    return { status: "failed", error: safeError(error, [phone]) }
  }
}
