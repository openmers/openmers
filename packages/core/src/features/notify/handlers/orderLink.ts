// Order link for the order and shipping mails: a buyer with an account gets their own order
// page (it asks them to sign in), a guest a signed one. The outbox row carries only the order id;
// a fresh `otk_` token is issued here, at send time, so the plain token lands in neither the outbox
// payload nor `notification_log` (only its SHA-256 is stored in `order_guest_access`). The base URL
// is the shop's own address (`links.ts`); without one the mail has no link.
import type { Platform } from "../../../platform"
import { issueGuestToken } from "../../orders/queries/getGuestOrder"
import { type SiteUrls, shopLink } from "./links"

/** Storefront page that reads `?token=` and shows the order through `shop.orders.guest`. */
export const GUEST_ORDER_PATH = "/order"

const LINKED_TYPES: ReadonlySet<string> = new Set([
  "order_placed",
  "payment_pending",
  "order_shipped",
  "order_delivered",
])

export async function withOrderLink(
  ctx: { platform: Pick<Platform, "db" | "atomic">; now: number },
  input: { type: string; salesChannelId: number; data: unknown },
  urls: SiteUrls = {},
): Promise<unknown> {
  if (!LINKED_TYPES.has(input.type) || typeof input.data !== "object" || input.data === null) {
    return input.data
  }
  const data = input.data as Record<string, unknown>
  if (typeof data.accountOrder === "string" && data.accountOrder.length > 0) {
    const path = `/account/orders/${encodeURIComponent(data.accountOrder)}`
    const url = await shopLink(ctx.platform, urls, input.salesChannelId, path)
    return url ? { ...data, url: url.toString() } : input.data
  }
  if (typeof data.order !== "string" || data.order.length === 0) return input.data
  const url = await shopLink(ctx.platform, urls, input.salesChannelId, GUEST_ORDER_PATH)
  if (!url) return input.data
  // shortcut: a retried send issues another token for the same order; tokens are revocable rows.
  url.searchParams.set("token", await issueGuestToken(ctx, data.order))
  return { ...data, url: url.toString() }
}
