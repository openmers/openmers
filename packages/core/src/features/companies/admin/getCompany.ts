import { companies, companyMembers, customers } from "@openmers/db"
import { asc, eq } from "drizzle-orm"
import type { Platform } from "../../../platform"
import type { CompanyDetail, CompanyMemberSummary } from "./types"

/** One company with its members; a missing company reads as `null` (the API maps it to 404). */
export async function getCompany(
  p: Pick<Platform, "db">,
  publicId: string,
): Promise<CompanyDetail | null> {
  const [row] = await p.db
    .select({
      id: companies.id,
      publicId: companies.publicId,
      name: companies.name,
      taxId: companies.taxId,
      taxIdType: companies.taxIdType,
      status: companies.status,
      paymentTermsDays: companies.paymentTermsDays,
      version: companies.version,
      createdAt: companies.createdAt,
      updatedAt: companies.updatedAt,
    })
    .from(companies)
    .where(eq(companies.publicId, publicId))
    .limit(1)
  if (!row) return null

  const members = await p.db
    .select({
      publicId: companyMembers.publicId,
      customerPublicId: customers.publicId,
      email: customers.email,
      firstName: customers.firstName,
      lastName: customers.lastName,
      role: companyMembers.role,
      createdAt: companyMembers.createdAt,
      updatedAt: companyMembers.updatedAt,
    })
    .from(companyMembers)
    .innerJoin(customers, eq(customers.id, companyMembers.customerId))
    .where(eq(companyMembers.companyId, row.id))
    .orderBy(asc(companyMembers.createdAt), asc(companyMembers.id))

  return {
    publicId: row.publicId,
    name: row.name,
    taxId: row.taxId,
    taxIdType: row.taxIdType,
    status: row.status,
    paymentTermsDays: row.paymentTermsDays,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    members: members.map(
      (member): CompanyMemberSummary => ({
        publicId: member.publicId,
        customerPublicId: member.customerPublicId,
        email: member.email,
        firstName: member.firstName,
        lastName: member.lastName,
        role: member.role,
        createdAt: member.createdAt,
        updatedAt: member.updatedAt,
      }),
    ),
  }
}
