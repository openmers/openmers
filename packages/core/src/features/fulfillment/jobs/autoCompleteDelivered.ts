import { channels, fulfillments, orders, returns } from "@openmers/db"
import { and, asc, eq, gt, sql } from "drizzle-orm"
import { ANONYMOUS_ACTOR } from "../../../ctx"
import type { Platform } from "../../../platform"
import { transitionOrder } from "../../orders/transitions/transitionOrder"
import { OrderError } from "../../orders/types"
import { resolveReturnSettings } from "../returns/settings"

export type AutoCompleteDeliveredInput = {
  now: number
  /** Orders read per page; the sweep keeps paging until no candidate is left. */
  pageSize?: number
  /** Orders completed in one sweep; the rest waits for the next one. */
  maxCompleted?: number
}

const DAY_MS = 86_400_000
const REQUEST_ID = "maintenance.orders.auto_complete_delivered"

/**
 * Moves delivered `placed` orders to `completed` once the channel's return window has closed. A row
 * qualifies only when the channel allows auto-completion, payment is fully settled, fulfillment is
 * delivered, there is no stock exception and no return is open (`requested`/`approved`). The window
 * starts at the last delivery timestamp of the delivered fulfillments and falls back to their last
 * update when `delivered_at` is missing. Each move goes through `transitionOrder`, so the event row
 * and audit are written.
 * The window is part of the query, so orders still inside it cost no row each sweep.
 * Paged by id and idempotent: a row that no longer matches is left alone on the next tick.
 */
export async function autoCompleteDelivered(
  platform: Platform,
  input: AutoCompleteDeliveredInput,
): Promise<number> {
  const left = { count: input.maxCompleted ?? 500 }
  const before = left.count
  for (const { id } of await platform.db.select({ id: channels.id }).from(channels)) {
    const settings = await resolveReturnSettings(platform.db, id)
    if (!settings.autoCompleteDelivered) continue
    const cutoff = input.now - settings.maxDays * DAY_MS
    await completeChannel(platform, input, { channelId: id, cutoff, left })
    if (left.count <= 0) break
  }
  return before - left.count
}

const deliveredAt = sql`coalesce(
  (SELECT max(f."delivered_at") FROM ${fulfillments} f
    WHERE f."order_id" = ${orders.id} AND f."state" = 'delivered'),
  (SELECT max(f."updated_at") FROM ${fulfillments} f
    WHERE f."order_id" = ${orders.id} AND f."state" = 'delivered')
)`

async function completeChannel(
  platform: Platform,
  input: AutoCompleteDeliveredInput,
  part: { channelId: number; cutoff: number; left: { count: number } },
): Promise<void> {
  const pageSize = input.pageSize ?? 50
  const { channelId, cutoff, left } = part
  let cursor = 0
  for (;;) {
    const page = await platform.db
      .select({ id: orders.id, publicId: orders.publicId })
      .from(orders)
      .where(
        and(
          gt(orders.id, cursor),
          eq(orders.channelId, channelId),
          eq(orders.state, "placed"),
          eq(orders.paymentStatus, "paid"),
          eq(orders.fulfillmentStatus, "delivered"),
          eq(orders.stockException, false),
          sql`${deliveredAt} < ${cutoff}`,
          sql`NOT EXISTS (SELECT 1 FROM ${returns} r WHERE r."order_id" = ${orders.id}
            AND r."state" NOT IN ('received', 'rejected'))`,
        ),
      )
      .orderBy(asc(orders.id))
      .limit(pageSize)
    for (const row of page) {
      if (left.count <= 0) return
      try {
        const moved = await transitionOrder(
          { platform, now: input.now, actor: ANONYMOUS_ACTOR, requestId: REQUEST_ID, channelId },
          { orderPublicId: row.publicId, to: "completed" },
        )
        if (moved) left.count -= 1
      } catch (error) {
        // A concurrent cancel or completion is expected; only unexpected errors fail the task.
        if (error instanceof OrderError) continue
        throw error
      }
    }
    if (page.length < pageSize) return
    cursor = page[page.length - 1]?.id ?? cursor
  }
}
