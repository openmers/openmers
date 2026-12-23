import { storeCreditEntries } from "@openmers/db"
import { and, eq, type SQL, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { ORDER_CREDIT_RESTORE_REASONS } from "../../storeCredit"

const REFUNDED = ORDER_CREDIT_RESTORE_REASONS[1]

export { creditSpentSql, orderValueSql } from "../../../lib/orderValue"

/** Condition on `store_credit_entries` aliased `sc`: credit given back for a refunded order. */
export const creditRefundWhere: SQL = sql`sc."reason" = ${REFUNDED} AND sc."amount" > 0`

/** When the order's credit refunds happened; the days a report has to follow. */
export async function creditRefundTimes(
  p: Pick<Platform, "db">,
  orderId: number,
): Promise<number[]> {
  const rows = await p.db
    .select({ at: storeCreditEntries.createdAt })
    .from(storeCreditEntries)
    .where(and(eq(storeCreditEntries.orderId, orderId), eq(storeCreditEntries.reason, REFUNDED)))
  return rows.map((row) => Number(row.at))
}
