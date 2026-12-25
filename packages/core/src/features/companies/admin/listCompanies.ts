import { companies } from "@openmers/db"
import { sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import { type Platform, sqlStatement } from "../../../platform"
import { assertCompanyStatus, decodeCompanyCursor, encodeCompanyCursor } from "./statements"
import type { CompanyListItem, CompanySummary } from "./types"

export type ListCompaniesInput = {
  /** Free text over name and tax id; capped at 100 characters. */
  q?: string
  status?: string
  /** By number of orders instead of newest first. A cursor belongs to its sort. */
  sort?: "created" | "orders"
  ascending?: boolean
  cursor?: string
  limit?: number
}

export const COMPANY_PAGE_MAX = 100

/** Companies newest first on `(created_at, id)`, or by their orders; search and status are bound parameters. */
export async function listCompanies(
  p: Pick<Platform, "batch">,
  input: ListCompaniesInput,
): Promise<{ items: CompanyListItem[]; nextCursor: string | null }> {
  assertCompanyStatus(input.status)
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 50)), COMPANY_PAGE_MAX)
  const where = [sql`1 = 1`]
  if (input.status) where.push(sql`${companies.status} = ${input.status}`)
  const term = input.q?.trim().slice(0, 100)
  if (term) {
    const pattern = `%${escapeLike(term)}%`
    where.push(sql`(${companies.name} LIKE ${pattern} ESCAPE '\\'
      OR COALESCE(${companies.taxId}, '') LIKE ${pattern} ESCAPE '\\')`)
  }
  const ordered = sql`FROM "orders" o WHERE o."company_id" = ${companies.id} AND o."state" <> 'cancelled'`
  const count = sql`(SELECT count(*) ${ordered})`
  const key = input.sort === "orders" ? count : sql`${companies.createdAt}`
  const [past, way] = input.ascending ? [sql`>`, sql`ASC`] : [sql`<`, sql`DESC`]
  if (input.cursor) {
    const [at, id] = decodeCompanyCursor(input.cursor)
    where.push(sql`(${key} ${past} ${at} OR (${key} = ${at} AND ${companies.id} ${past} ${id}))`)
  }
  const filters = sql.join(where, sql` AND `)
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT ${companies.id}, ${companies.publicId}, ${companies.name},
        ${companies.taxId}, ${companies.taxIdType}, ${companies.status},
        ${companies.paymentTermsDays}, ${companies.priceListId}, ${companies.version},
        ${companies.createdAt}, ${companies.updatedAt},
        (SELECT "public_id" FROM "price_lists" WHERE "id" = ${companies.priceListId}) AS price_list,
        ${count} AS "order_count", ${key} AS "sort_key",
        (SELECT json_group_array(json_object('currency', s."currency", 'amount', s."amount")) FROM (
          SELECT o."currency", sum(o."total_gross") AS "amount" ${ordered} GROUP BY o."currency") s) AS "sales",
        (SELECT json_object('email', cu."email",
            'name', nullif(trim(coalesce(cu."first_name", '') || ' ' || coalesce(cu."last_name", '')), ''))
          FROM "company_members" cm JOIN "customers" cu ON cu."id" = cm."customer_id"
          WHERE cm."company_id" = ${companies.id} ORDER BY cm."role" = 'admin' DESC, cm."id" LIMIT 1) AS "contact"
      FROM ${companies} WHERE ${filters}
      ORDER BY ${key} ${way}, ${companies.id} ${way} LIMIT ${limit + 1}`),
  ])
  const page = rows.slice(0, limit)
  const last = page[page.length - 1]
  return {
    items: page.map((row) => ({
      publicId: String(row.public_id),
      name: String(row.name),
      taxId: row.tax_id === null ? null : String(row.tax_id),
      taxIdType: row.tax_id_type === null ? null : String(row.tax_id_type),
      status: String(row.status) as CompanySummary["status"],
      paymentTermsDays: row.payment_terms_days === null ? null : Number(row.payment_terms_days),
      priceListId: row.price_list === null ? null : String(row.price_list),
      version: Number(row.version),
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
      orderCount: Number(row.order_count),
      sales: JSON.parse(String(row.sales)) as CompanyListItem["sales"],
      contact: row.contact ? (JSON.parse(String(row.contact)) as CompanyListItem["contact"]) : null,
    })),
    nextCursor:
      rows.length > limit && last
        ? encodeCompanyCursor([Number(last.sort_key), Number(last.id)])
        : null,
  }
}
