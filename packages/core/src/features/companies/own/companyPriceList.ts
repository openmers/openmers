import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { rolesWithAbility } from "../roles"

const ORDER_ROLES: readonly string[] = rolesWithAbility("order")

/**
 * Price list assigned to the customer's company for cart/checkout pricing. With an explicit
 * `companyId` (the order's chosen company) that company is used after membership + approval checks;
 * otherwise only an unambiguous answer counts: the customer must belong to exactly one approved
 * company with a role that can order (checkout binds the order to it then, so the cart price is the
 * charged price), and that company must have a price list. Returns the internal price list id or `null`.
 */
export async function resolveCompanyPriceListId(
  p: Pick<Platform, "batch">,
  input: { customerId: number; companyId?: number | null },
): Promise<number | null> {
  const { customerId, companyId } = input
  const [rows = []] = await p.batch([
    companyId !== null && companyId !== undefined
      ? sqlStatement(sql`SELECT c."price_list_id" FROM "company_members" m
          JOIN "companies" c ON c."id" = m."company_id"
          WHERE m."customer_id" = ${customerId} AND c."id" = ${companyId}
            AND c."status" = 'approved'`)
      : sqlStatement(sql`SELECT c."price_list_id", m."role" FROM "company_members" m
          JOIN "companies" c ON c."id" = m."company_id"
          WHERE m."customer_id" = ${customerId} AND c."status" = 'approved'`),
  ])
  if (companyId !== null && companyId !== undefined) {
    const row = rows[0]
    return row?.price_list_id === null || row?.price_list_id === undefined
      ? null
      : Number(row.price_list_id)
  }
  if (rows.length !== 1 || !ORDER_ROLES.includes(String(rows[0]?.role))) return null
  const value = rows[0]?.price_list_id
  return value === null || value === undefined ? null : Number(value)
}
