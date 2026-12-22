import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"

export type OrderDiscount = {
  /** The promotion's name when the order was placed; `null` for a discount given by hand. */
  name: string | null
  couponCode: string | null
  amount: number
}

/** What made up the order's discount, one row per promotion; admin only. */
export async function orderDiscounts(
  platform: Pick<Platform, "batch">,
  orderPublicId: string,
): Promise<OrderDiscount[]> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT max(a."description") AS "name", max(p."coupon_code") AS "code",
        sum(a."amount") AS "amount"
      FROM "order_adjustments" a
      JOIN "orders" o ON o."id" = a."order_id"
      LEFT JOIN "promotions" p ON p."id" = a."promotion_id"
      WHERE o."public_id" = ${orderPublicId}
      GROUP BY a."source", a."promotion_id"
      ORDER BY min(a."id")`),
  ])
  return rows.map((row) => ({
    name: row.name == null ? null : String(row.name),
    couponCode: row.code == null ? null : String(row.code),
    amount: Number(row.amount),
  }))
}
