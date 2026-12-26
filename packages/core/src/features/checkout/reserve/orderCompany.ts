import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { type CompanyRole, rolesWithAbility } from "../../companies"
import { CheckoutError } from "../types"

/** Roles that may place a company order (`order` ability). */
export const ORDER_ABLE_ROLES = rolesWithAbility("order")

/**
 * Company an order belongs to. The company id, when given, is a public id and must match one of
 * the customer's own memberships. Zero memberships means no company (an explicit id is refused);
 * one membership binds automatically only when it can order (approved, order role), else the order
 * stays personal (another id is refused); two or more require an explicit id. An explicit id is
 * bound as is: approval and role checks stay in createReservation.
 */
export async function resolveOrderCompany(
  p: Pick<Platform, "batch">,
  customerId: number | null,
  companyPublicId?: string,
): Promise<number | null> {
  if (customerId === null) {
    if (companyPublicId !== undefined) {
      throw new CheckoutError("COMPANY_ORDER_NOT_ALLOWED", "order has no customer for the company")
    }
    return null
  }
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT m."company_id", c."public_id", c."status", m."role" FROM "company_members" m
      JOIN "companies" c ON c."id" = m."company_id"
      WHERE m."customer_id" = ${customerId} ORDER BY m."company_id"`),
  ])
  if (rows.length === 0) {
    if (companyPublicId !== undefined) {
      throw new CheckoutError("COMPANY_ORDER_NOT_ALLOWED", "company is not one of the customer's")
    }
    return null
  }
  if (rows.length === 1) {
    const row = rows[0]
    if (row && companyPublicId !== undefined && String(row.public_id) !== companyPublicId) {
      throw new CheckoutError("COMPANY_ORDER_NOT_ALLOWED", "company is not one of the customer's")
    }
    if (!row) return null
    const canOrder = orderCompanyAllowed({
      status: String(row.status),
      role: String(row.role) as CompanyRole,
    })
    return companyPublicId !== undefined || canOrder ? Number(row.company_id) : null
  }
  if (companyPublicId === undefined) {
    throw new CheckoutError("INVALID_INPUT", "company required")
  }
  const match = rows.find((row) => String(row.public_id) === companyPublicId)
  if (!match) {
    throw new CheckoutError("COMPANY_ORDER_NOT_ALLOWED", "company is not one of the customer's")
  }
  return Number(match.company_id)
}

export type OrderCompanyState = {
  status: string
  role: CompanyRole
  /** Orders of this gross amount or more need an approver; `null` = none do. */
  approval?: { from: number; currency: string } | null
} | null

/** Current status and role of one customer in one company; `null` when the membership is gone. */
export async function readOrderCompany(
  p: Pick<Platform, "batch">,
  customerId: number,
  companyId: number,
): Promise<OrderCompanyState> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT c."status", c."approval_from", c."approval_currency", m."role"
      FROM "company_members" m
      JOIN "companies" c ON c."id" = m."company_id"
      WHERE m."company_id" = ${companyId} AND m."customer_id" = ${customerId}`),
  ])
  const row = rows[0]
  if (!row) return null
  return {
    status: String(row.status),
    role: String(row.role) as CompanyRole,
    approval:
      row.approval_from == null || row.approval_currency == null
        ? null
        : { from: Number(row.approval_from), currency: String(row.approval_currency) },
  }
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
