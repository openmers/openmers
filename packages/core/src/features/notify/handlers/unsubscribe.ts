// One-click unsubscribe for marketing types (RFC 8058): a signed link on the shop's own
// address goes into the footer and the `List-Unsubscribe` headers. The token is signed here, at send
// time, so it lands in neither the outbox payload nor `notification_log`. Without a signer, a
// shop address or a signable address there is no link, and the caller does not send the mail.
import { escapeHtml } from "../../../lib/html"
import type { Platform } from "../../../platform"
import type { NotificationLang } from "../types"
import { type SiteUrls, shopLink } from "./links"

/** Structural slice of the customers feature's unsubscribe signer; notify does not import it. */
export type UnsubscribeTokenSigner = { sign(email: string): Promise<string> }

/** Storefront page that confirms the token and accepts the one-click POST. */
export const UNSUBSCRIBE_PATH = "/unsubscribe"

export type MarketingFooter = {
  html: string
  text: string
  headers: Readonly<Record<string, string>>
}

const LABEL: Record<NotificationLang, { note: string; action: string }> = {
  en: {
    note: "You receive this e-mail because you agreed to marketing mail.",
    action: "Unsubscribe",
  },
  tr: {
    note: "Bu e-postayı pazarlama iletilerine izin verdiğiniz için alıyorsunuz.",
    action: "Abonelikten çık",
  },
}

export async function marketingFooter(
  p: Pick<Platform, "db">,
  input: {
    signer: UnsubscribeTokenSigner | undefined
    salesChannelId: number
    recipient: string
    lang: NotificationLang
    urls?: SiteUrls
  },
): Promise<MarketingFooter | null> {
  if (!input.signer) return null
  const url = await shopLink(p, input.urls ?? {}, input.salesChannelId, UNSUBSCRIBE_PATH)
  if (!url) return null
  let token: string
  try {
    token = await input.signer.sign(input.recipient)
  } catch {
    return null
  }
  url.searchParams.set("token", token)
  const href = url.toString()
  const label = LABEL[input.lang]
  return {
    html:
      `<p style="margin:24px 0 0;font-size:12px">${escapeHtml(label.note)} ` +
      `<a href="${escapeHtml(href)}">${escapeHtml(label.action)}</a></p>`,
    text: `\n\n${label.note}\n${label.action}: ${href}\n`,
    headers: {
      "List-Unsubscribe": `<${href}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  }
}
