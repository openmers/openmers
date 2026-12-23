import { auditLog } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, guardedInsertStatement } from "../../platform"
import { type AuditEntry, auditValues } from "../audit"

/**
 * Conditional audit insert whose `after.balance` is the ledger sum read by the statement itself.
 * Placed after the ledger insert in the same `atomic()`, it records the balance that write left,
 * even when another entry landed between the caller's read and the write.
 */
export function balanceAuditStatement(
  entry: AuditEntry,
  now: number,
  when: SQL,
  /** `coming`: the audit row is written before the entry of this amount. */
  ledger: { customerId: number; currency: string; coming?: number },
): AtomicStatement {
  const values = auditValues(entry, now)
  const balance = sql`(SELECT coalesce(sum("amount"), 0) FROM "store_credit_entries"
    WHERE "customer_id" = ${ledger.customerId} AND "currency" = ${ledger.currency}) + ${ledger.coming ?? 0}`
  return guardedInsertStatement(
    auditLog,
    { ...values, after: sql`json_set(${JSON.stringify(values.after)}, '$.balance', ${balance})` },
    when,
  )
}
