import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { OPEN_RESERVATION_STATUSES, type StoreCreditSnapshot } from "../types"

const open = sql.join(
  OPEN_RESERVATION_STATUSES.map((s) => sql`${s}`),
  sql`, `,
)

/** Ledger balance minus the credit open reservations of the customer already hold. */
function freeCreditSql(customerId: number, currency: string): SQL {
  return sql`((SELECT coalesce(sum("amount"), 0) FROM "store_credit_entries"
      WHERE "customer_id" = ${customerId} AND "currency" = ${currency})
    - (SELECT coalesce(sum(json_extract("snapshot", '$.storeCredit.amount')), 0)
      FROM "checkout_reservations" WHERE "status" IN (${open})
        AND json_extract("snapshot", '$.storeCredit.customerId') = ${customerId}
        AND json_extract("snapshot", '$.currency') = ${currency}))`
}

/** Credit a new reservation may still apply: balance not held by another open checkout. */
export async function availableCredit(
  platform: Pick<Platform, "batch">,
  customerId: number,
  currency: string,
): Promise<number> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT ${freeCreditSql(customerId, currency)} AS "free"`),
  ])
  return Math.max(0, Number(rows[0]?.free ?? 0))
}

/** Reservation insert condition, so two concurrent reserves cannot both take the same credit. */
export function creditHoldGuard(credit: StoreCreditSnapshot | null | undefined, currency: string) {
  if (!credit || credit.amount <= 0) return sql`1 = 1`
  return sql`${freeCreditSql(credit.customerId, currency)} >= ${credit.amount}`
}
