import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { channels } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../platform"
import { type DeliveryOptions, previewMarketingMail } from "../notify"
import { checkedBlocks } from "./check"
import { type MessageScene, renderBlocks } from "./render"
import { type ChatMessage, renderChat } from "./renderText"
import { type MessageChannel, MessageError } from "./types"

/** The shop a message is written for, in the customer's language when the shop speaks it. */
export async function shopScene(p: Pick<Platform, "db">, channelId: number, locale: string | null) {
  const [channel] = await p.db
    .select({ name: channels.statementName, lang: channels.defaultLang, langs: channels.langs })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  if (!channel) throw new MessageError("NOT_FOUND", "sales channel not found")
  const langs = channel.langs as string[]
  const lang = langs.find((one) => one === locale) ?? channel.lang
  return { channelId, lang, defaultLang: channel.lang, shopName: channel.name ?? "" }
}

/** The shop with a made-up customer, for a look and for a test. */
export async function sampleScene(
  p: Pick<Platform, "db">,
  channelId: number,
): Promise<MessageScene> {
  const shop = await shopScene(p, channelId, null)
  return { ...shop, firstName: "Ada", trigger: "", about: null, sample: true }
}

/** Parts as they would arrive: a mail in the shop's layout or a chat message, with products standing
 * for the customer's own. */
export async function renderMessage(
  p: Pick<Platform, "db" | "batch" | "storage">,
  channelId: number,
  message: { channel: MessageChannel; blocks: readonly MessageBlock[] },
  urls: DeliveryOptions["urls"],
): Promise<{ html: string; chat: ChatMessage | null }> {
  const blocks = checkedBlocks(message.blocks)
  const scene = await sampleScene(p, channelId)
  if (message.channel === "whatsapp")
    return { html: "", chat: await renderChat(p, blocks, scene, { urls }) }
  const html = await renderBlocks(p, blocks, scene)
  return {
    html: await previewMarketingMail(p, { salesChannelId: channelId, html }, urls),
    chat: null,
  }
}
