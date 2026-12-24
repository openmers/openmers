import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../../platform"
import type { PaymentMethod } from "../../registry/paymentMethods"
import { type TermsEligibility, termsEligibility } from "./eligibility"

type Reader = Pick<Platform, "batch">

export type TermsOrder = { gross: number; currency: string }

/**
 * Whether this company may order now and pay later. With a limit, what it already owes plus this
 * order must fit; an order in another currency than the limit's cannot be compared, so it does not.
 */
export async function companyTerms(
  p: Reader,
  companyId: number | null,
  now: number,
  order: TermsOrder,
): Promise<TermsEligibility> {
  if (companyId === null) return { ok: false, reason: "NOT_APPROVED" }
  const [[row] = []] = await p.batch([
    sqlStatement(sql`SELECT c."status", c."payment_terms_days" AS "days",
        (SELECT count(*) FROM "orders" o WHERE o."company_id" = c."id"
          AND o."payment_status" = 'awaiting' AND o."state" <> 'cancelled'
          AND o."payment_due_at" < ${now}) AS "overdue",
        c."credit_limit" AS "credit_limit", c."credit_currency" AS "credit_currency",
        (SELECT coalesce(sum(o."total_gross"), 0) FROM "orders" o WHERE o."company_id" = c."id"
          AND o."payment_status" = 'awaiting' AND o."state" <> 'cancelled'
          AND o."payment_due_at" IS NOT NULL AND o."currency" = c."credit_currency") AS "owed"
      FROM "companies" c WHERE c."id" = ${companyId}`),
  ])
  return termsEligibility({
    approved: row?.status === "approved",
    termDays: row?.days == null ? null : Number(row.days),
    overdueCount: Number(row?.overdue ?? 0),
    ...(row?.credit_limit == null
      ? {}
      : {
          credit: {
            left:
              order.currency === row.credit_currency
                ? Number(row.credit_limit) - Number(row.owed)
                : -1,
            order: order.gross,
          },
        }),
  })
}

/** The methods this buyer sees: paying later is left out unless their company may. */
export async function withoutTerms<M extends Pick<PaymentMethod, "handler">>(
  p: Reader,
  methods: readonly M[],
  companyId: number | null,
  now: number,
  order: TermsOrder,
): Promise<M[]> {
  const asks = methods.some((method) => method.handler.needsTerms)
  const allowed = asks && (await companyTerms(p, companyId, now, order)).ok
  return methods.filter((method) => allowed || !method.handler.needsTerms)
}
