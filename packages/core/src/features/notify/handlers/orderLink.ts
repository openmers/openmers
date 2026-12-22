// Order link for every mail whose data carries `orderLinkData`: a buyer with an account gets their own order
// page (it asks them to sign in), a guest a signed one. The outbox row carries only the order id;
// a fresh `otk_` token is issued here, at send time, so the plain token lands in neither the outbox
// payload nor `notification_log` (only its SHA-256 is stored in `order_guest_access`). The base URL
// is the shop's own address (`links.ts`); without one the mail has no link.
import type { Platform } from "../../../platform"
import { issueGuestToken } from "../../orders/queries/getGuestOrder"
import { type SiteUrls, shopLink } from "./links"

/** Storefront page that reads `?token=` and shows the order through `shop.orders.guest`. */
export const GUEST_ORDER_PATH = "/order"

export async function withOrderLink(
  ctx: { platform: Pick<Platform, "db" | "atomic">; now: number },
  input: {
    salesChannelId: number
    data: unknown /** `/tr`, or "" for the default language. */
    langPath?: string
  },
  urls: SiteUrls = {},
): Promise<unknown> {
  if (typeof input.data !== "object" || input.data === null) return input.data
  const data = input.data as Record<string, unknown>
  const langPath = input.langPath ?? ""
  if (typeof data.accountOrder === "string" && data.accountOrder.length > 0) {
    const path = `${langPath}/account/orders/${encodeURIComponent(data.accountOrder)}`
    const url = await shopLink(ctx.platform, urls, input.salesChannelId, path)
    return url ? { ...data, url: url.toString() } : input.data
  }
  if (typeof data.order !== "string" || data.order.length === 0) return input.data
  const url = await shopLink(ctx.platform, urls, input.salesChannelId, langPath + GUEST_ORDER_PATH)
  if (!url) return input.data
  // shortcut: a retried send issues another token for the same order; tokens are revocable rows.
  url.searchParams.set("token", await issueGuestToken(ctx, data.order))
  return { ...data, url: url.toString() }
}
