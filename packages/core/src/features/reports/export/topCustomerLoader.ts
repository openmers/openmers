import { customers, orders } from "@openmers/db"
import { and, asc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm"
import { toMajorUnits } from "../../../lib/money"
import type { Platform } from "../../../platform"
import { orderValueSql } from "../queries/orderCredit"
import type { RowLoader } from "./rows"

/** Top customers per currency for the range; the cursor is an offset, not a row id. */
export function topCustomerLoader(
  p: Pick<Platform, "db">,
  channelId: number,
  range: { start: number; end: number } | null,
): RowLoader {
  return async (after, limit) => {
    if (!range) return []
    const displayName = sql<string>`coalesce(nullif(trim(coalesce(${customers.firstName}, '') ||
      ' ' || coalesce(${customers.lastName}, '')), ''), ${customers.email})`
    const total = sql<number>`coalesce(sum(${orderValueSql}), 0)`
    const rows = await p.db
      .select({
        customer: customers.publicId,
        currency: orders.currency,
        displayName,
        orderCount: sql<number>`count(*)`,
        total,
      })
      .from(orders)
      .innerJoin(customers, eq(customers.id, orders.customerId))
      .where(
        and(
          eq(orders.channelId, channelId),
          ne(orders.state, "cancelled"),
          inArray(orders.paymentStatus, ["paid", "partially_refunded"]),
          gte(orders.placedAt, range.start),
          lt(orders.placedAt, range.end),
        ),
      )
      .groupBy(orders.currency, customers.id)
      .orderBy(sql`${total} DESC`, asc(customers.id), asc(orders.currency))
      .limit(limit)
      .offset(after)
    return rows.map((row, index) => ({
      id: after + index + 1,
      cells: [
        row.customer,
        row.displayName,
        Number(row.orderCount),
        toMajorUnits(Number(row.total), row.currency),
        row.currency,
      ],
    }))
  }
}
