import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { OrderError } from "../types"

// Both expressions read the order row aliased `"orders"`, so they fit a guarded `EXISTS` over
// `orders` and the `WHERE` of an `UPDATE "orders"` alike.

/**
 * Nothing is owed: a zero total, or settled money covers the total (the `s >= t` branch of
 * `paymentStatusSql`). Later refunds do not reopen it; authorized-only money does not count.
 */
export const fullyPaidSql = sql`("orders"."total_gross" <= 0 OR coalesce((SELECT sum(p."amount")
  FROM "payments" p WHERE p."order_id" = "orders"."id" AND p."state" = 'settled'), 0)
  >= "orders"."total_gross")`

/**
 * A physical line still has units no live shipment covers (same coverage as
 * `fulfillmentStatusSql`). Digital lines never block; removed units are already gone from
 * `order_lines.quantity`.
 */
export const leftToShipSql = sql`EXISTS (SELECT 1 FROM "order_lines" l
  WHERE l."order_id" = "orders"."id" AND l."fulfillment_type" = 'physical'
  AND l."quantity" > coalesce((SELECT sum(fl."quantity") FROM "fulfillment_lines" fl
    JOIN "fulfillments" f ON f."id" = fl."fulfillment_id"
    WHERE fl."order_line_id" = l."id" AND f."state" <> 'cancelled'), 0))`

/** Write guard for `-> completed`; re-checked inside the atomic write so a race cannot slip by. */
export const completableSql = sql`(${fullyPaidSql} AND NOT ${leftToShipSql})`

export type OrderCompletion = { canComplete: boolean; completeBlockedReason: string | null }

/** Shared completion rule: the view's advisory fields and the write guard both call this. */
export function orderCompletion(input: {
  state: string
  fullyPaid: boolean
  leftToShip: boolean
}): OrderCompletion {
  const completeBlockedReason =
    input.state !== "placed"
      ? "order cannot be completed: it is not open"
      : !input.fullyPaid
        ? "order cannot be completed: it is not fully paid"
        : input.leftToShip
          ? "order cannot be completed: some items have not been shipped yet"
          : null
  return { canComplete: completeBlockedReason === null, completeBlockedReason }
}

/** Reads the order's current facts and evaluates the shared completion rule. */
export async function assessOrderCompletion(
  platform: Pick<Platform, "batch">,
  orderPublicId: string,
): Promise<OrderCompletion> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT "state", ${fullyPaidSql} AS "paid", ${leftToShipSql} AS "open"
      FROM "orders" WHERE "public_id" = ${orderPublicId}`),
  ])
  const row = rows[0]
  if (!row) throw new OrderError("NOT_FOUND", "order not found")
  return orderCompletion({
    state: String(row.state),
    fullyPaid: Number(row.paid) !== 0,
    leftToShip: Number(row.open) !== 0,
  })
}

/** Reads the order now and throws a readable refusal when it cannot be completed yet. */
export async function assertCompletable(
  platform: Pick<Platform, "batch">,
  orderPublicId: string,
): Promise<void> {
  const completion = await assessOrderCompletion(platform, orderPublicId)
  if (!completion.canComplete) {
    throw new OrderError(
      "INVALID_TRANSITION",
      completion.completeBlockedReason ?? "cannot complete",
    )
  }
}
