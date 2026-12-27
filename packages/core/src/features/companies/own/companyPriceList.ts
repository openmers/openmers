import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { rolesWithAbility } from "../roles"

const ORDER_ROLES: readonly string[] = rolesWithAbility("order")

/** Company the customer buys for, with the price list the shop agreed with it. */
export type BuyingCompany = { companyId: number; priceListId: number | null }

/**
 * Company that counts for the prices and promotions of a cart. With an explicit `companyId` (the
 * order's chosen company) that company is used after membership + approval checks; otherwise only an
 * unambiguous answer counts: the customer must belong to exactly one approved company with a role
 * that can order (checkout binds the order to it then, so the cart price is the charged price).
 */
export async function resolveBuyingCompany(
  p: Pick<Platform, "batch">,
  input: { customerId: number; companyId?: number | null },
): Promise<BuyingCompany | null> {
  const { customerId, companyId } = input
  const chosen = companyId !== null && companyId !== undefined
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT c."id", c."price_list_id", m."role" FROM "company_members" m
      JOIN "companies" c ON c."id" = m."company_id"
      WHERE m."customer_id" = ${customerId} AND c."status" = 'approved'
        ${chosen ? sql`AND c."id" = ${companyId}` : sql``}`),
  ])
  const [row] = rows
  if (!row || (!chosen && (rows.length !== 1 || !ORDER_ROLES.includes(String(row.role))))) {
    return null
  }
  return {
    companyId: Number(row.id),
    priceListId: row.price_list_id == null ? null : Number(row.price_list_id),
  }
}

/** Internal id of the price list of `resolveBuyingCompany`, or `null`. */
export async function resolveCompanyPriceListId(
  p: Pick<Platform, "batch">,
  input: { customerId: number; companyId?: number | null },
): Promise<number | null> {
  return (await resolveBuyingCompany(p, input))?.priceListId ?? null
}
