import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import {
  buildNotifyStatements,
  customerName,
  loadOrderRecipient,
  orderLinkData,
} from "../handlers/shared"
import { toNotificationLang } from "../types"

/** One order gets at most one such mail in this time, however often it is asked for. */
const AGAIN_MS = 10 * 60_000

/**
 * Mails the link of an order to its own buyer when number and e-mail belong together. It tells the
 * caller nothing, so nobody can find out who ordered here; the address typed is never written to.
 */
export async function sendOrderLink(
  ctx: { platform: Pick<Platform, "db" | "batch" | "atomic">; now: number; channelId: number },
  input: { number: string; email: string },
): Promise<void> {
  const { platform: p, now, channelId } = ctx
  const number = input.number.trim().replace(/^#/, "")
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT o."public_id" FROM "orders" o
      JOIN "customers" cu ON cu."id" = o."customer_id"
      WHERE o."channel_id" = ${channelId} AND o."number" IN (${number}, ${number.toUpperCase()})
        AND lower(trim(cu."email")) = ${input.email.trim().toLowerCase()} LIMIT 1`),
  ])
  if (!rows[0]) return
  const order = String(rows[0].public_id)
  const loaded = await loadOrderRecipient(p, order)
  if (!loaded) return
  await p.atomic(
    await buildNotifyStatements(p, {
      now,
      sourcePublicId: `order_link:${order}:${Math.floor(now / AGAIN_MS)}`,
      type: "order_link",
      salesChannelId: channelId,
      lang: toNotificationLang(loaded.order.lang),
      recipient: loaded.email,
      about: { order },
      data: {
        number: loaded.order.number,
        customerName: customerName(loaded.customer),
        ...orderLinkData(loaded.customer, order),
      },
    }),
  )
}
