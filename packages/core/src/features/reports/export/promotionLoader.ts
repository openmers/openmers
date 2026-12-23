import { channels, orderAdjustments, orders, promotionChannels, promotions } from "@openmers/db"
import { and, asc, eq, gt, sql } from "drizzle-orm"
import { toMajorUnits } from "../../../lib/money"
import type { Platform } from "../../../platform"
import type { RowLoader } from "./rows"

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString())

/** Promotions of the channel; the discount given counts its orders in the channel's own currency. */
export function promotionLoader(p: Pick<Platform, "db">, channelId: number): RowLoader {
  return async (after, limit) => {
    const rows = await p.db
      .select({
        id: promotions.id,
        publicId: promotions.publicId,
        name: promotions.name,
        couponCode: promotions.couponCode,
        codes: sql<number>`(SELECT count(*) FROM promotion_codes c WHERE c.promotion_id = ${promotions.id})`,
        enabled: promotions.enabled,
        startsAt: promotions.startsAt,
        endsAt: promotions.endsAt,
        used: promotions.used,
        usageLimit: promotions.usageLimit,
        perCustomerLimit: promotions.perCustomerLimit,
        given: sql<number>`coalesce((SELECT sum(${orderAdjustments.amount}) FROM ${orderAdjustments}
          JOIN ${orders} ON ${orders.id} = ${orderAdjustments.orderId}
          WHERE ${orderAdjustments.promotionId} = ${promotions.id} AND ${orders.channelId} = ${channelId}
            AND ${orders.currency} = ${channels.defaultCurrency} AND ${orders.state} <> 'cancelled'), 0)`,
        currency: channels.defaultCurrency,
      })
      .from(promotions)
      .innerJoin(
        promotionChannels,
        and(
          eq(promotionChannels.promotionId, promotions.id),
          eq(promotionChannels.channelId, channelId),
        ),
      )
      .innerJoin(channels, eq(channels.id, channelId))
      .where(gt(promotions.id, after))
      .orderBy(asc(promotions.id))
      .limit(limit)
    return rows.map((r) => ({
      id: r.id,
      cells: [
        r.publicId,
        r.name,
        r.couponCode,
        r.codes,
        r.enabled ? "yes" : "no",
        iso(r.startsAt),
        iso(r.endsAt),
        r.used,
        r.usageLimit,
        r.perCustomerLimit,
        toMajorUnits(Number(r.given), r.currency),
        r.currency,
      ],
    }))
  }
}
