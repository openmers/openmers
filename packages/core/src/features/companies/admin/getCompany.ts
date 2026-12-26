import {
  companies,
  companyAddresses,
  companyMembers,
  customers,
  orders,
  priceLists,
} from "@openmers/db"
import { and, asc, eq, isNotNull, ne, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import type { CompanyAddressSummary, CompanyDetail, CompanyMemberSummary } from "./types"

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
      creditLimit: companies.creditLimit,
      creditCurrency: companies.creditCurrency,
      approvalFrom: companies.approvalFrom,
      approvalCurrency: companies.approvalCurrency,
      priceListId: priceLists.publicId,
      version: companies.version,
      createdAt: companies.createdAt,
      updatedAt: companies.updatedAt,
    })
    .from(companies)
    .leftJoin(priceLists, eq(priceLists.id, companies.priceListId))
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

  const owed = await p.db
    .select({ currency: orders.currency, amount: sql<number>`sum(${orders.totalGross})` })
    .from(orders)
    .where(
      and(
        eq(orders.companyId, row.id),
        eq(orders.paymentStatus, "awaiting"),
        ne(orders.state, "cancelled"),
        isNotNull(orders.paymentDueAt),
      ),
    )
    .groupBy(orders.currency)

  const addresses = await p.db
    .select({
      publicId: companyAddresses.publicId,
      type: companyAddresses.type,
      label: companyAddresses.label,
      contactName: companyAddresses.contactName,
      addressLine1: companyAddresses.addressLine1,
      addressLine2: companyAddresses.addressLine2,
      city: companyAddresses.city,
      region: companyAddresses.region,
      district: companyAddresses.district,
      postalCode: companyAddresses.postalCode,
      country: companyAddresses.country,
      phone: companyAddresses.phone,
      createdAt: companyAddresses.createdAt,
      updatedAt: companyAddresses.updatedAt,
    })
    .from(companyAddresses)
    .where(eq(companyAddresses.companyId, row.id))
    .orderBy(asc(companyAddresses.createdAt), asc(companyAddresses.id))

  return {
    publicId: row.publicId,
    name: row.name,
    taxId: row.taxId,
    taxIdType: row.taxIdType,
    status: row.status,
    paymentTermsDays: row.paymentTermsDays,
    creditLimit:
      row.creditLimit === null || row.creditCurrency === null
        ? null
        : { amount: row.creditLimit, currency: row.creditCurrency },
    approvalLimit:
      row.approvalFrom === null || row.approvalCurrency === null
        ? null
        : { amount: row.approvalFrom, currency: row.approvalCurrency },
    owed,
    priceListId: row.priceListId,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    addresses: addresses.map(
      (address): CompanyAddressSummary => ({
        publicId: address.publicId,
        type: address.type,
        label: address.label,
        contactName: address.contactName,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        city: address.city,
        region: address.region,
        district: address.district,
        postalCode: address.postalCode,
        country: address.country,
        phone: address.phone,
        createdAt: address.createdAt,
        updatedAt: address.updatedAt,
      }),
    ),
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
