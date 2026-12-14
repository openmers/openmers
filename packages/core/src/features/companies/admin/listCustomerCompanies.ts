import { customers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { listOwnCompanies, type OwnCompany } from "../own/getOwnCompany"

/** A customer's company memberships for admin reads; `null` when the customer does not exist. */
export async function listCustomerCompanies(
  p: Pick<Platform, "db">,
  customerPublicId: string,
): Promise<OwnCompany[] | null> {
  const [customer] = await p.db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.publicId, customerPublicId))
    .limit(1)
  if (!customer) return null
  return listOwnCompanies(p, customer.id)
}
