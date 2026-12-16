import { companies, companyMemberRoles, companyStatuses, priceLists } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Db } from "../../../platform"
import { validateTaxIdFormat } from "../validateTaxIdFormat"
import { CompanyAdminError } from "./types"

type Cursor = [createdAt: number, id: number]

export function encodeCompanyCursor(cursor: Cursor): string {
  return btoa(JSON.stringify(cursor)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

export function decodeCompanyCursor(value: string): Cursor {
  try {
    const parsed: unknown = JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/")))
    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      parsed.every((n) => Number.isSafeInteger(n))
    ) {
      return parsed as Cursor
    }
  } catch {}
  throw new CompanyAdminError("INVALID_INPUT", "invalid cursor")
}

/** `%` and `_` in user input are literals; the query always binds them as parameters. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

export function assertCompanyStatus(value: string | undefined): void {
  if (value !== undefined && !(companyStatuses as readonly string[]).includes(value)) {
    throw new CompanyAdminError("INVALID_INPUT", "unknown company status")
  }
}

export function assertCompanyRole(value: string): void {
  if (!(companyMemberRoles as readonly string[]).includes(value)) {
    throw new CompanyAdminError("INVALID_INPUT", "unknown company member role")
  }
}

export function assertPaymentTerms(value: number | null | undefined): void {
  if (value === null || value === undefined) return
  if (!Number.isInteger(value) || value < 0 || value > 3650) {
    throw new CompanyAdminError("INVALID_INPUT", "payment terms must be 0-3650 days")
  }
}

/** Resolves an optional price list public id to its internal id; unknown ids are refused. */
export async function resolveCompanyPriceList(
  db: Db,
  publicId: string | null | undefined,
): Promise<number | null> {
  if (publicId === null || publicId === undefined) return null
  const [row] = await db
    .select({ id: priceLists.id })
    .from(priceLists)
    .where(eq(priceLists.publicId, publicId))
    .limit(1)
  if (!row) throw new CompanyAdminError("INVALID_INPUT", "unknown price list")
  return row.id
}

export function assertCompanyName(value: string): string {
  const name = value.trim()
  if (name.length === 0) throw new CompanyAdminError("INVALID_INPUT", "name cannot be empty")
  if (name.length > 200) throw new CompanyAdminError("INVALID_INPUT", "name is too long")
  return name
}

/**
 * Format-only tax id normalization. A type implies an id (`TR` VKN/TCKN); without a type the raw
 * value is stored and not checked, because only the country rule table can interpret it.
 */
export function normalizeTaxId(
  taxIdType: string | null | undefined,
  taxId: string | null | undefined,
): { taxId: string | null; taxIdType: string | null } {
  const type = taxIdType?.trim().toUpperCase() || null
  const id = taxId?.replace(/\s+/g, "").trim() || null
  if (type !== null) {
    if (id === null) {
      throw new CompanyAdminError("INVALID_INPUT", "tax id is required when a type is given")
    }
    if (!validateTaxIdFormat(type, id)) {
      throw new CompanyAdminError("INVALID_INPUT", "invalid tax id format")
    }
  }
  return { taxId: id, taxIdType: type }
}

/** Version miss: `NOT_FOUND` when the company is gone, otherwise a stale-version `CONFLICT`. */
export async function classifyCompanyMiss(db: Db, publicId: string): Promise<never> {
  const row = (
    await db
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.publicId, publicId))
      .limit(1)
  )[0]
  if (!row) throw new CompanyAdminError("NOT_FOUND", "company not found")
  throw new CompanyAdminError("CONFLICT", "version conflict: company changed concurrently")
}

/** Maps SQLite constraint errors to expected company errors; others are rethrown. */
export function mapCompanyWriteError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error)
  if (/UNIQUE/i.test(message) && /company_members\.company_id/i.test(message)) {
    throw new CompanyAdminError("CONFLICT", "customer is already a member of this company")
  }
  if (/UNIQUE/i.test(message) && /companies\.public_id/i.test(message)) {
    throw new CompanyAdminError("CONFLICT", "public id is already used")
  }
  throw error
}
