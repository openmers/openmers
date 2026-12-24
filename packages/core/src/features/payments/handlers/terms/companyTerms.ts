import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../../platform"
import type { PaymentMethod } from "../../registry/paymentMethods"
import { type TermsEligibility, termsEligibility } from "./eligibility"

type Reader = Pick<Platform, "batch">

/** Whether this company may order now and pay later. */
export async function companyTerms(
  p: Reader,
  companyId: number | null,
  now: number,
): Promise<TermsEligibility> {
  if (companyId === null) return { ok: false, reason: "NOT_APPROVED" }
  const [[row] = []] = await p.batch([
    sqlStatement(sql`SELECT c."status", c."payment_terms_days" AS "days",
        (SELECT count(*) FROM "orders" o WHERE o."company_id" = c."id"
          AND o."payment_status" = 'awaiting' AND o."state" <> 'cancelled'
          AND o."payment_due_at" < ${now}) AS "overdue"
      FROM "companies" c WHERE c."id" = ${companyId}`),
  ])
  return termsEligibility({
    approved: row?.status === "approved",
    termDays: row?.days == null ? null : Number(row.days),
    overdueCount: Number(row?.overdue ?? 0),
  })
}

/** The methods this buyer sees: paying later is left out unless their company may. */
export async function withoutTerms<M extends Pick<PaymentMethod, "handler">>(
  p: Reader,
  methods: readonly M[],
  companyId: number | null,
  now: number,
): Promise<M[]> {
  const asks = methods.some((method) => method.handler.needsTerms)
  const allowed = asks && (await companyTerms(p, companyId, now)).ok
  return methods.filter((method) => allowed || !method.handler.needsTerms)
}
