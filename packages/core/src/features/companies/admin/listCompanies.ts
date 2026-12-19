import { companies } from "@openmers/db"
import { sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import { type Platform, sqlStatement } from "../../../platform"
import { assertCompanyStatus, decodeCompanyCursor, encodeCompanyCursor } from "./statements"
import type { CompanySummary } from "./types"

export type ListCompaniesInput = {
  /** Free text over name and tax id; capped at 100 characters. */
  q?: string
  status?: string
  cursor?: string
  limit?: number
}

export const COMPANY_PAGE_MAX = 100

/** Companies newest first on `(created_at, id)`; search and status are bound parameters. */
export async function listCompanies(
  p: Pick<Platform, "batch">,
  input: ListCompaniesInput,
): Promise<{ items: CompanySummary[]; nextCursor: string | null }> {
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
  if (input.cursor) {
    const [at, id] = decodeCompanyCursor(input.cursor)
    where.push(
      sql`(${companies.createdAt} < ${at} OR (${companies.createdAt} = ${at} AND ${companies.id} < ${id}))`,
    )
  }
  const filters = sql.join(where, sql` AND `)
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT ${companies.id}, ${companies.publicId}, ${companies.name},
        ${companies.taxId}, ${companies.taxIdType}, ${companies.status},
        ${companies.paymentTermsDays}, ${companies.priceListId}, ${companies.version},
        ${companies.createdAt}, ${companies.updatedAt},
        (SELECT "public_id" FROM "price_lists" WHERE "id" = ${companies.priceListId}) AS price_list
      FROM ${companies} WHERE ${filters}
      ORDER BY ${companies.createdAt} DESC, ${companies.id} DESC LIMIT ${limit + 1}`),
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
    })),
    nextCursor:
      rows.length > limit && last
        ? encodeCompanyCursor([Number(last.created_at), Number(last.id)])
        : null,
  }
}
