// A marketing mail the shop wrote itself (e-mail campaigns): the shop's layout around the given body,
// always with a working unsubscribe link. Who may get it is the caller's check.
import type { Platform } from "../../../platform"
import { loadStoreBrand } from "../../settings"
import { currentSender } from "../service"
import { layoutForChannel } from "../template/layout"
import { toNotificationLang } from "../types"
import type { DeliveryOptions } from "./delivery"
import { shopLink } from "./links"
import { htmlToText, namedSender, resolveChannel } from "./message"
import { marketingFooter, UNSUBSCRIBE_PATH } from "./unsubscribe"

type P = Pick<Platform, "db" | "storage" | "secrets" | "outside">

export type MarketingMail = {
  salesChannelId: number
  recipient: string
  /** Language of the unsubscribe line; the shop's default without one. */
  lang: unknown
  subject: string
  html: string
  /** Named in the links to the shop, so its visits show up in the reports. */
  campaign?: string
  idempotencyKey: string
}

/** Why the shop cannot send marketing mail at all, in words for the admin; `null` when it can. */
export async function marketingMailBlocker(
  p: P,
  salesChannelId: number,
  options: DeliveryOptions,
): Promise<string | null> {
  if (!(await currentSender(p, options))) return "Set up an e-mail service first"
  if (
    !options.unsubscribe ||
    !(await shopLink(p, options.urls ?? {}, salesChannelId, UNSUBSCRIBE_PATH))
  ) {
    return "The shop has no web address yet, so the unsubscribe link would not work"
  }
  return null
}

/** A mail has no page to resolve `/path` against. */
function withOrigin(html: string, origin: string): string {
  return html.replace(/\b(src|href)="\/(?!\/)/gi, `$1="${origin}/`)
}

/** Marks the links into the shop; a link the author marked already stays as written. */
function withCampaign(html: string, origin: string, campaign: string): string {
  return html.replace(/\bhref="([^"]+)"/gi, (whole, raw: string) => {
    const url = URL.canParse(raw) ? new URL(raw.replaceAll("&amp;", "&")) : null
    if (url?.origin !== origin || url.searchParams.has("utm_source")) return whole
    url.searchParams.set("utm_source", "email")
    url.searchParams.set("utm_campaign", campaign)
    return `href="${url.toString().replaceAll("&", "&amp;")}"`
  })
}

/** The mail as a customer sees it, without the unsubscribe line that is personal to each. */
export async function previewMarketingMail(
  p: Pick<Platform, "db" | "storage">,
  input: { salesChannelId: number; html: string },
  urls: DeliveryOptions["urls"],
): Promise<string> {
  const [channel, shop] = await Promise.all([
    resolveChannel(p, input.salesChannelId),
    shopLink(p, urls ?? {}, input.salesChannelId, "/"),
  ])
  const html = shop ? withOrigin(input.html, shop.origin) : input.html
  return layoutForChannel(p, input.salesChannelId, html, channel?.lang ?? "en")
}

export async function sendMarketingMail(
  p: P,
  mail: MarketingMail,
  options: DeliveryOptions,
): Promise<{ providerId: string | null }> {
  const { salesChannelId, recipient } = mail
  const [channel, sender, shop] = await Promise.all([
    resolveChannel(p, salesChannelId),
    currentSender(p, options),
    shopLink(p, options.urls ?? {}, salesChannelId, "/"),
  ])
  const footer =
    channel &&
    (await marketingFooter(p, {
      signer: options.unsubscribe,
      salesChannelId,
      recipient,
      lang: mail.lang ? toNotificationLang(mail.lang) : channel.lang,
      urls: options.urls,
    }))
  if (!sender || !footer || !shop)
    throw new Error("marketing mail needs a sender and a shop address")
  const { contactEmail } = await loadStoreBrand(p, salesChannelId)
  const absolute = withOrigin(mail.html, shop.origin)
  const html = mail.campaign ? withCampaign(absolute, shop.origin, mail.campaign) : absolute
  return sender.email.send({
    to: recipient,
    from: namedSender(sender.from ?? "no-reply@localhost", channel.name),
    ...(contactEmail ? { replyTo: contactEmail } : {}),
    subject: mail.subject,
    html: await layoutForChannel(p, salesChannelId, html + footer.html, channel.lang),
    text: htmlToText(html) + footer.text,
    idempotencyKey: mail.idempotencyKey,
    headers: footer.headers,
  })
}
