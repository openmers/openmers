import { sql } from "drizzle-orm"

export function orderCompanyTermsDays(companyId: number | null) {
  return companyId === null
    ? null
    : sql`(SELECT "payment_terms_days" FROM "companies" WHERE "id" = ${companyId})`
}
