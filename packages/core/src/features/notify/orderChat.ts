import { notificationSettings } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { JobContext, OutboxJob } from "../../jobs/types"
import type { SiteUrls } from "./handlers/links"
import { readMessage, renderMessage, resolveChannel } from "./handlers/message"
import { withOrderLink } from "./handlers/orderLink"
import { NOTIFY_SEND_TOPIC } from "./handlers/shared"
import { notificationType } from "./types"

/** Hands an order mail to a chat of the buyer too; does nothing when they asked for none. */
export type OrderChat = (job: OutboxJob, ctx: JobContext) => Promise<void>

/** Order a mail to its buyer is about; `null` for any other mail. */
export function orderOfMail(payload: Record<string, unknown>): string | null {
  // The buyer asked for this one by mail, to prove who they are.
  if (payload.channel !== "email" || payload.type === "order_link") return null
  const { order } = (payload.about ?? {}) as Record<string, unknown>
  return typeof order === "string" ? order : null
}

/**
 * An order mail as a short text, with the shop's own words when it changed the mail; `null` when the
 * shop turned the message off.
 */
export async function orderMailText(
  ctx: JobContext,
  payload: Record<string, unknown>,
  urls?: SiteUrls,
): Promise<{ title: string; text: string; url: string | null; lang: string } | null> {
  const p = ctx.platform
  const message = readMessage(payload, NOTIFY_SEND_TOPIC)
  const definition = message && notificationType(message.type)
  const channel = message && (await resolveChannel(p, message.salesChannelId))
  if (!definition || !channel) return null
  const [setting] = await p.db
    .select({ enabled: notificationSettings.enabled })
    .from(notificationSettings)
    .where(
      and(
        eq(notificationSettings.salesChannelId, channel.id),
        eq(notificationSettings.type, message.type),
        eq(notificationSettings.channel, "email"),
      ),
    )
    .limit(1)
  if (setting?.enabled === false) return null
  const lang = typeof message.lang === "string" ? message.lang : channel.lang
  const parsed = definition.dataSchema.parse(message.data) as Record<string, unknown>
  const { subject, text } = await renderMessage(p, {
    type: message.type,
    lang,
    salesChannelId: channel.id,
    data: parsed,
  })
  // The link becomes a button, so the text is written without it.
  const linked = await withOrderLink(
    ctx,
    { salesChannelId: channel.id, data: parsed, langPath: channel.langPath(message.lang) },
    urls,
  )
  const { url } = linked as { url?: unknown }
  return { title: subject, text: text.trim(), url: typeof url === "string" ? url : null, lang }
}
