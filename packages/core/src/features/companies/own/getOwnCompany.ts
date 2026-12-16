import type { CompanyMemberRole, CompanyStatus } from "@openmers/db"
import { companies, companyMembers, priceLists } from "@openmers/db"
import { desc, eq } from "drizzle-orm"
import type { Platform } from "../../../platform"

export type OwnCompany = {
  publicId: string
  name: string
  status: CompanyStatus
  role: CompanyMemberRole
  paymentTermsDays: number | null
  priceListName: string | null
}

/** Every company membership of one customer, newest first. */
export async function listOwnCompanies(
  p: Pick<Platform, "db">,
  customerId: number,
): Promise<OwnCompany[]> {
  const rows = await p.db
    .select({
      publicId: companies.publicId,
      name: companies.name,
      status: companies.status,
      role: companyMembers.role,
      paymentTermsDays: companies.paymentTermsDays,
      priceListName: priceLists.name,
    })
    .from(companyMembers)
    .innerJoin(companies, eq(companies.id, companyMembers.companyId))
    .leftJoin(priceLists, eq(priceLists.id, companies.priceListId))
    .where(eq(companyMembers.customerId, customerId))
    .orderBy(desc(companyMembers.createdAt), desc(companyMembers.id))
  return rows
}

/** The signed-in customer's latest company membership, or `null` when none exists. */
export async function getOwnCompany(
  p: Pick<Platform, "db">,
  customerId: number,
): Promise<OwnCompany | null> {
  return (await listOwnCompanies(p, customerId))[0] ?? null
}
