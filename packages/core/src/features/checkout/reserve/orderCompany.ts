import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { rolesWithAbility } from "../../companies"

/** Roles that may place a company order (`order` ability). */
export const ORDER_ABLE_ROLES = rolesWithAbility("order")

/**
 * Company an order belongs to when the customer is a member of exactly one company. Zero or more
 * than one membership is ambiguous, so no company is attached (company switching is a later item).
 */
export async function resolveOrderCompany(
  p: Pick<Platform, "batch">,
  customerId: number | null,
): Promise<number | null> {
  if (customerId === null) return null
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "company_id" FROM "company_members"
      WHERE "customer_id" = ${customerId} ORDER BY "company_id"`),
  ])
  const row = rows[0]
  return rows.length === 1 && row ? Number(row.company_id) : null
}

export type OrderCompanyState = { status: string; role: string } | null

/** Current status and role of one customer in one company; `null` when the membership is gone. */
export async function readOrderCompany(
  p: Pick<Platform, "batch">,
  customerId: number,
  companyId: number,
): Promise<OrderCompanyState> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT c."status", m."role" FROM "company_members" m
      JOIN "companies" c ON c."id" = m."company_id"
      WHERE m."company_id" = ${companyId} AND m."customer_id" = ${customerId}`),
  ])
  const row = rows[0]
  return row ? { status: String(row.status), role: String(row.role) } : null
}

/** Approved company and a role with the `order` ability. */
export function orderCompanyAllowed(state: OrderCompanyState): boolean {
  return (
    state !== null &&
    state.status === "approved" &&
    (ORDER_ABLE_ROLES as readonly string[]).includes(state.role)
  )
}

/**
 * Reservation atomic() guard: the same membership read again as a condition. A suspension, status
 * change or role change between the check and the write makes the reservation lose the race.
 */
export function orderCompanyGuardSql(customerId: number, companyId: number) {
  const roles = sql.join(
    ORDER_ABLE_ROLES.map((role) => sql`${role}`),
    sql`, `,
  )
  return sql`EXISTS (SELECT 1 FROM "company_members" m JOIN "companies" c ON c."id" = m."company_id"
    WHERE m."company_id" = ${companyId} AND m."customer_id" = ${customerId}
      AND c."status" = 'approved' AND m."role" IN (${roles}))`
}
