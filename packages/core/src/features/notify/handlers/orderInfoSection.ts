import { orders } from "@openmers/db"
import { eq } from "drizzle-orm"
import { escapeHtml } from "../../../lib/html"
import type { Platform } from "../../../platform"
import { orderInfoOf } from "../../orders/info/orderInfo"

const WITH_INFO = new Set([
  "order_placed",
  "payment_pending",
  "order_shipped",
  "order_ready",
  "order_delivered",
])

/** What the shop's own apps wrote on the order, under the mails about it. */
export async function orderInfoSection(
  p: Pick<Platform, "db">,
  type: string,
  data: unknown,
): Promise<{ html: string; text: string } | null> {
  if (!WITH_INFO.has(type)) return null
  const { order, accountOrder } = data as { order?: string; accountOrder?: string }
  const id = order ?? accountOrder
  if (!id) return null
  const [row] = await p.db
    .select({ customFields: orders.customFields })
    .from(orders)
    .where(eq(orders.publicId, id))
    .limit(1)
  const lines = orderInfoOf(row?.customFields)
  if (lines.length === 0) return null
  const html = lines.map(
    ({ label, value }) => `<strong>${escapeHtml(label)}</strong>: ${escapeHtml(value)}`,
  )
  return {
    html: `<p>${html.join("<br>")}</p>`,
    text: `\n\n${lines.map(({ label, value }) => `${label}: ${value}`).join("\n")}`,
  }
}
