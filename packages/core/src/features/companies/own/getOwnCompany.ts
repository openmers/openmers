import type { CompanyMemberRole, CompanyStatus } from "@openmers/db"
import { companies, companyMembers } from "@openmers/db"
import { desc, eq } from "drizzle-orm"
import type { Platform } from "../../../platform"

export type OwnCompany = {
  publicId: string
  name: string
  status: CompanyStatus
  role: CompanyMemberRole
}

/** The signed-in customer's latest company membership, or `null` when none exists. */
export async function getOwnCompany(
  p: Pick<Platform, "db">,
  customerId: number,
): Promise<OwnCompany | null> {
  const [row] = await p.db
    .select({
      publicId: companies.publicId,
      name: companies.name,
      status: companies.status,
      role: companyMembers.role,
    })
    .from(companyMembers)
    .innerJoin(companies, eq(companies.id, companyMembers.companyId))
    .where(eq(companyMembers.customerId, customerId))
    .orderBy(desc(companyMembers.createdAt), desc(companyMembers.id))
    .limit(1)
  return row ?? null
}
