import { sql } from "drizzle-orm"
import { payByInvoice } from "../../payments/handlers/payByInvoice"

export function orderCompanyTermsDays(companyId: number | null) {
  return companyId === null
    ? null
    : sql`(SELECT "payment_terms_days" FROM "companies" WHERE "id" = ${companyId})`
}

const DAY_MS = 86_400_000

/** When an order that is paid later has to be paid; `null` for every other way of paying. */
export function orderPaymentDueAt(companyId: number | null, methodId: number, now: number) {
  return companyId === null
    ? null
    : sql`(SELECT ${now} + c."payment_terms_days" * ${DAY_MS} FROM "companies" c
        JOIN "payment_methods" m ON m."id" = ${methodId} AND m."handler_code" = ${payByInvoice.code}
        WHERE c."id" = ${companyId})`
}
