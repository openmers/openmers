import { orders } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"

/**
 * Store credit an order spent (`orderId`: the outer query's order id column). An order stores what
 * was left to pay and books the credit as a discount; the reports treat credit as money the shop
 * already holds, so they add it back to the gross and take it off the discount.
 */
export const creditSpentSql = (orderId: SQL): SQL<number> =>
  sql<number>`(SELECT coalesce(-sum(sc."amount"), 0) FROM "store_credit_entries" sc
    WHERE sc."order_id" = ${orderId} AND sc."amount" < 0)`

/** What the order was worth: the money due plus the store credit spent on it. */
export const orderValueSql: SQL<number> = sql<number>`(${orders.totalGross} + ${creditSpentSql(sql`"orders"."id"`)})`
