import { notificationLog, notificationSettings } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import type { Platform } from "../../../platform"
import { newPublicId } from "../../ids"
import { isBounced } from "../handlers/delivery"
import { orderCancelledHandler } from "../handlers/orderCancelled"
import { orderDeliveredHandler } from "../handlers/orderDelivered"
import { orderPlacedHandler } from "../handlers/orderPlaced"
import { orderShippedHandler } from "../handlers/orderShipped"
import { loadOrderRecipient } from "../handlers/shared"
import { NotificationAdminError } from "./errors"

const HANDLERS: Record<string, JobHandler> = {
  order_placed: orderPlacedHandler,
  payment_pending: orderPlacedHandler,
  order_shipped: orderShippedHandler,
  order_ready: orderShippedHandler,
  order_delivered: orderDeliveredHandler,
  order_cancelled: orderCancelledHandler,
}

/** Mails of an order that can be written again from what the order says now. */
export const RESENDABLE_MAILS: readonly string[] = Object.keys(HANDLERS)

/**
 * Writes a mail of the order's history again, with today's content, to the address the customer has
 * now. The caller has checked that the admin may write to the order.
 */
export async function resendOrderMessage(
  ctx: { platform: Platform; now: number },
  input: { orderPublicId: string; messageId: string },
): Promise<{ type: string }> {
  const p = ctx.platform
  const [row] = await p.db
    .select()
    .from(notificationLog)
    .where(
      and(
        eq(notificationLog.outboxPublicId, input.messageId),
        eq(notificationLog.orderPublicId, input.orderPublicId),
        eq(notificationLog.channel, "email"),
      ),
    )
    .limit(1)
  const handler = row && HANDLERS[row.type]
  if (!handler) throw new NotificationAdminError("NOT_FOUND", "this message cannot be sent again")
  const [to, [setting]] = await Promise.all([
    loadOrderRecipient(p, input.orderPublicId),
    p.db
      .select({ enabled: notificationSettings.enabled })
      .from(notificationSettings)
      .where(
        and(
          eq(notificationSettings.salesChannelId, row.salesChannelId),
          eq(notificationSettings.type, row.type),
          eq(notificationSettings.channel, "email"),
        ),
      )
      .limit(1),
  ])
  if (!to) throw new NotificationAdminError("CONFLICT", "the customer has no e-mail address")
  if (setting?.enabled === false) {
    throw new NotificationAdminError("CONFLICT", "this mail is turned off in the settings")
  }
  if (await isBounced(p, to.email)) {
    throw new NotificationAdminError(
      "CONFLICT",
      "mails to this address came back; correct it first",
    )
  }
  const job = {
    id: 0,
    publicId: newPublicId("evt_"),
    kind: "event" as const,
    topic: "order.message_again",
    payload: { order: input.orderPublicId, fulfillment: row.fulfillmentPublicId },
    appInstallationId: null,
    attempts: 0,
  }
  await handler(job, ctx)
  return { type: row.type }
}
